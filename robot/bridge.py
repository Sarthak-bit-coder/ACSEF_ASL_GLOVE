#!/usr/bin/env python3
"""SignSense robot bridge. Runs on the Raspberry Pi.

The explorer page (open it with ?robot=http://<pi-address>:8765) POSTs each pose to /pose:
  {"seconds": 0.7, "arms": {"right": {"J1": 15, "f2": 100, ...}, "left": {...}}}
Joint angles are degrees, finger values 0-100: the same numbers the 3D model uses.

Arm joints  -> ST3215 bus servos through the Waveshare driver board (USB serial).
Fingers     -> MG90S servos through the PCA9685 (I2C).

Safe by default: without --live nothing is sent, packets are only printed.
    python3 robot/bridge.py            # dry run, any computer
    python3 robot/bridge.py --live     # Pi with the hardware connected
    python3 robot/bridge.py --selftest
Live needs:  pip install pyserial smbus2   and I2C enabled (raspi-config).
"""
import argparse, json, threading, time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

# ---- wiring (from src/data/wiring.json and parts.json) -----------------------------------------
LIMITS = {'J1': (-40, 170), 'J2': (-30, 150), 'J2T': (-90, 90), 'J3': (0, 150), 'J4': (-150, 150), 'J5': (-90, 90)}
SERVO_ID = {'J1': 1, 'J2': 2, 'J2T': 6, 'J3': 3, 'J4': 4, 'J5': 5}  # left arm adds 10
ID_OFFSET = {'right': 0, 'left': 10}
FINGERS = ['f1', 'f2', 'f3', 'f4', 'f5', 'f6', 'f7']  # thumb curl, index, middle, ring, pinky, thumb swing, thumb rotation
FINGER_CH0 = {'right': 0, 'left': 8}  # PCA9685 channel of f1
PCA_ADDR = 0x40

# ---- CALIBRATION: placeholders until the arm is built. Do not run --live on a real arm before this. ----
# ZERO: servo tick (0-4095, 4096 = 360 degrees) at which the joint is at 0 degrees in the model.
# DIR: +1 or -1, whether a positive model angle turns the servo up or down. Left arms are mirrored, so check both.
ZERO = {s: {j: 2048 for j in SERVO_ID} for s in ID_OFFSET}
DIR = {s: {j: 1 for j in SERVO_ID} for s in ID_OFFSET}
# Finger servo angle at finger value 0 and 100. Keep inside the range the finger can move without stalling.
FINGER_DEG = {s: [(20, 160)] * 7 for s in ID_OFFSET}
PULSE_US = (500, 2400)  # MG90S pulse for 0 and 180 degrees

clamp = lambda v, lo, hi: max(lo, min(hi, v))


def packet(servo_id, instruction, params):
    """Feetech serial servo packet: FF FF id len instr params checksum."""
    body = [servo_id, len(params) + 2, instruction, *params]
    return bytes([0xFF, 0xFF, *body, ~sum(body) & 0xFF])


def sync_write(addr, rows):
    """One packet that sets the same registers on many servos so they start together. rows: [(id, bytes)]."""
    params = [addr, len(rows[0][1])] + [b for sid, data in rows for b in (sid, *data)]
    return packet(0xFE, 0x83, params)


class Robot:
    def __init__(self, live, port):
        self.live, self.gen, self.lock = live, 0, threading.Lock()
        self.ticks, self.finger = {}, {}  # last commanded values
        if live:
            import serial, smbus2  # only needed on the Pi
            self.ser = serial.Serial(port, 1000000, timeout=0.1)
            self.i2c = smbus2.SMBus(1)
            self.i2c.write_byte_data(PCA_ADDR, 0x00, 0x10)  # sleep so the prescaler can be set
            self.i2c.write_byte_data(PCA_ADDR, 0xFE, 121)  # 50 Hz
            self.i2c.write_byte_data(PCA_ADDR, 0x00, 0x20)  # wake, auto-increment
            time.sleep(0.005)
            self.bus(packet(0xFE, 0x03, [40, 1]))  # torque on for every servo

    def bus(self, data):
        with self.lock:
            if self.live:
                self.ser.write(data)
            else:
                print('servo bus', data.hex(' '))

    def pwm(self, channel, degrees):
        off = round((PULSE_US[0] + degrees / 180 * (PULSE_US[1] - PULSE_US[0])) * 4096 / 20000)
        with self.lock:
            if self.live:
                self.i2c.write_i2c_block_data(PCA_ADDR, 0x06 + 4 * channel, [0, 0, off & 255, off >> 8])
            else:
                print(f'pca9685 ch{channel} {degrees:.0f} deg (count {off})')

    def move(self, arms, seconds):
        with self.lock:
            self.gen += 1
            gen = self.gen  # a newer pose cancels this finger ramp
        rows, ramps = [], []
        for side, pose in arms.items():
            if side not in ID_OFFSET:
                continue
            for joint, base_id in SERVO_ID.items():
                if joint not in pose:
                    continue
                deg = clamp(float(pose[joint]), *LIMITS[joint])
                ticks = clamp(round(ZERO[side][joint] + DIR[side][joint] * deg * 4096 / 360), 0, 4095)
                sid = base_id + ID_OFFSET[side]
                prev = self.ticks.get(sid)
                # the servo has no move-time register we rely on, so pick the speed (ticks/s) that arrives on time
                speed = 1000 if prev is None else clamp(round(abs(ticks - prev) / seconds), 50, 3400)
                self.ticks[sid] = ticks
                rows.append((sid, bytes([50, ticks & 255, ticks >> 8, 0, 0, speed & 255, speed >> 8])))  # acc, pos, time, speed
            for i, key in enumerate(FINGERS):
                if key in pose:
                    k = (side, i)
                    ramps.append((FINGER_CH0[side] + i, FINGER_DEG[side][i], self.finger.get(k), clamp(float(pose[key]), 0, 100), k))
        if rows:
            self.bus(sync_write(41, rows))  # register 41 = acceleration, then position, time, speed
        steps = max(1, round(seconds * 50))  # MG90S has no speed control, so ramp it ourselves
        for n in range(1, steps + 1):
            if gen != self.gen:
                return
            for ch, (lo, hi), start, end, k in ramps:
                value = end if start is None else start + (end - start) * n / steps
                self.pwm(ch, lo + (hi - lo) * value / 100)
                if n == steps:
                    self.finger[k] = end
            time.sleep(0.02)


def handler(robot):
    class Handler(BaseHTTPRequestHandler):
        def reply(self, code, body=b'ok'):
            self.send_response(code)
            self.send_header('Access-Control-Allow-Origin', '*')
            self.send_header('Access-Control-Allow-Headers', '*')
            self.end_headers()
            self.wfile.write(body)

        do_GET = lambda self: self.reply(200, b'signsense bridge ' + (b'LIVE' if robot.live else b'dry-run'))
        do_OPTIONS = lambda self: self.reply(204, b'')

        def do_POST(self):
            try:
                data = json.loads(self.rfile.read(int(self.headers.get('Content-Length', 0))))
                arms, seconds = data['arms'], clamp(float(data.get('seconds', 0.7)), 0.1, 10)
                assert isinstance(arms, dict)
            except (ValueError, KeyError, TypeError, AssertionError):
                return self.reply(400, b'bad pose')
            robot.move(arms, seconds)
            self.reply(200)

        log_message = lambda *a: None

    return Handler


def selftest():
    assert packet(1, 1, []) == bytes.fromhex('FFFF010201FB')  # ping servo 1, checksum from the Feetech docs
    assert sync_write(41, [(1, b'\x00\x01'), (2, b'\x00\x02')]) == packet(0xFE, 0x83, [41, 2, 1, 0, 1, 2, 0, 2])
    robot = Robot(False, '')
    robot.move({'right': {'J1': 999, 'J3': 90, 'f2': 100}}, 0.1)  # J1 must clamp to 170 degrees
    assert robot.ticks[1] == round(2048 + 170 * 4096 / 360)
    assert robot.ticks[3] == 2048 + 1024
    print('selftest ok')


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('--live', action='store_true', help='drive the real servos')
    ap.add_argument('--port', default='/dev/ttyACM0', help='Waveshare driver serial port')
    ap.add_argument('--listen', type=int, default=8765)
    ap.add_argument('--selftest', action='store_true')
    args = ap.parse_args()
    if args.selftest:
        selftest()
    else:
        print(f'bridge on :{args.listen} ({"LIVE" if args.live else "dry run"})')
        ThreadingHTTPServer(('0.0.0.0', args.listen), handler(Robot(args.live, args.port))).serve_forever()
