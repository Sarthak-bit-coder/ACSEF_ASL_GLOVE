FeatureScript 3149;
import(path : "onshape/std/common.fs", version : "3149.0");

// Editable CAD copy of phalanx() in src/model/hand.js plus its hinge pin.
// The code stays the source of the printed STLs: a change made here does NOT reach exports/.
// Differences from the STL: the loft is smooth (the code's is straight between sections, 28 facets)
// and the pin is unioned into one solid. All lengths in mm.
//
//   part              length  radius  tip
//   index 1/2/3       30 22 19   8.30 7.47 6.64    no no yes
//   middle 1/2/3      32 23 18   8.50 7.65 6.80    no no yes
//   ring 1/2/3        30 22 18   8.10 7.29 6.48    no no yes
//   pinky 1/2/3       24 18 16   7.30 6.57 5.84    no no yes
//   thumb 1/2/3       36 27 22   10.584 8.82 7.84  no no yes
// Left and right hands use the same shape (it is symmetric about the YZ plane).

annotation { "Feature Type Name" : "SignSense phalanx" }
export const signsensePhalanx = defineFeature(function(context is Context, id is Id, definition is map)
    precondition
    {
        annotation { "Name" : "Segment length" }
        isLength(definition.segmentLength, { (millimeter) : [10, 30, 60] } as LengthBoundSpec);

        annotation { "Name" : "Knuckle radius" }
        isLength(definition.knuckleRadius, { (millimeter) : [4, 8.3, 14] } as LengthBoundSpec);

        annotation { "Name" : "Fingertip" }
        definition.isTip is boolean;
    }
    {
        const len = definition.segmentLength / millimeter;
        const r = definition.knuckleRadius / millimeter;

        // [y, k]: half width in X is r * k, half depth in Z is r * k * 0.93
        var sections = [[r * 0.5, 0.55], [r * 0.2, 0.9], [-r * 0.15, 1.02], [-r * 0.8, 0.9], [-len * 0.6, 0.82]];
        const end = definition.isTip
            ? [[-len + r * 0.9, 0.82], [-len + r * 0.5, 0.72], [-len + r * 0.18, 0.5], [-len, 0.12]]
            : [[-len + r * 0.75, 0.9], [-len + r * 0.45, 0.72], [-len + r * 0.35, 0.45]];
        sections = concatenateArrays([sections, end]);
        sections = sort(sections, function(a, b) { return a[0] - b[0]; });

        const n = 2.3; // superellipse exponent
        const count = 48;
        var profiles = [];
        var sketches = [];
        for (var i = 0; i < size(sections); i += 1)
        {
            const halfX = r * sections[i][1];
            const halfZ = halfX * 0.93;
            var points = [];
            for (var j = 0; j < count; j += 1)
            {
                const t = j / count * 360 * degree;
                const c = cos(t);
                const s = sin(t);
                const rho = (abs(c / halfX) ^ n + abs(s / halfZ) ^ n) ^ (-1 / n);
                points = append(points, vector(rho * c, rho * s) * millimeter);
            }
            points = append(points, points[0]); // closes the spline

            const sketchId = id + ("section" ~ i);
            const sketch = newSketchOnPlane(context, sketchId, {
                        "sketchPlane" : plane(vector(0, sections[i][0], 0) * millimeter, vector(0, 1, 0), vector(1, 0, 0))
                    });
            skFitSpline(sketch, "ring", { "points" : points });
            skSolve(sketch);
            profiles = append(profiles, qSketchRegion(sketchId));
            sketches = append(sketches, qCreatedBy(sketchId, EntityType.BODY));
        }

        opLoft(context, id + "loft", { "profileSubqueries" : profiles });

        fCylinder(context, id + "pin", {
                    "bottomCenter" : vector(-r * 1.04, 0, 0) * millimeter,
                    "topCenter" : vector(r * 1.04, 0, 0) * millimeter,
                    "radius" : 2.1 * millimeter
                });

        opBoolean(context, id + "union", {
                    "tools" : qUnion([qCreatedBy(id + "loft", EntityType.BODY), qCreatedBy(id + "pin", EntityType.BODY)]),
                    "operationType" : BooleanOperationType.UNION
                });

        opDeleteBodies(context, id + "cleanup", { "entities" : qUnion(sketches) });
    });
