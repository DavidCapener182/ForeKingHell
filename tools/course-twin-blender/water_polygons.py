"""Assemble complete mapped ponds, preserving dry islands and causeways."""

def _stitch(parts):
    """Join consecutive member ways in either orientation. Never bridge a gap."""
    result = []
    while parts:
        member, ring = parts.pop()
        members = [member]
        while ring[0] != ring[-1]:
            for i, (other, part) in enumerate(parts):
                if part[0] == ring[-1] or part[-1] == ring[-1]:
                    ring = ring + (part if part[0] == ring[-1] else part[::-1])[1:]
                    members.append(other)
                    parts.pop(i)
                    break
            else:
                return None
        if len(ring) < 4 or len(set(ring[:-1])) != len(ring) - 1:
            return None
        result.append((ring, members))
    return result


def _contains(ring, point, nodes):
    x, y = point["lon"], point["lat"]
    inside = False
    a = nodes[ring[0]]
    for ref in ring[1:]:
        b = nodes[ref]
        if (a["lat"] > y) != (b["lat"] > y):
            t = (y - a["lat"]) / (b["lat"] - a["lat"])
            if x < a["lon"] + t * (b["lon"] - a["lon"]):
                inside = not inside
        a = b
    return inside


def water_relations(doc, nodes):
    """Only accept complete ways from this bounded, already downloaded extract."""
    ways = {way.get("id"): [pt.get("ref") for pt in way.findall("nd")]
            for way in doc.findall("way")}
    for relation in doc.findall("relation"):
        tags = {t.get("k"): t.get("v") for t in relation.findall("tag")}
        if tags.get("type") != "multipolygon":
            continue
        if tags.get("natural") != "water" and tags.get("landuse") != "reservoir":
            continue
        parts = {"outer": [], "inner": []}
        for member in relation.findall("member"):
            role = member.get("role") or "outer"
            if role not in parts:
                continue
            way_id = member.get("ref")
            refs = ways.get(way_id, [])
            if member.get("type") != "way" or len(refs) < 2 or any(n not in nodes for n in refs):
                break
            parts[role].append((way_id, refs))
        else:
            boundaries = _stitch(parts["outer"])
            islands = _stitch(parts["inner"])
            if not boundaries or islands is None:
                continue
            holes = [[] for _ in boundaries]
            for island, ids in islands:
                owners = [i for i, (ring, _) in enumerate(boundaries)
                          if all(_contains(ring, nodes[n], nodes) for n in island[:-1])]
                if len(owners) != 1:
                    break
                owner = owners[0]
                holes[owner].append([nodes[n] for n in island])
                # Suppress matching standalone ways only when this particular
                # pond is retained by the terrain-bounds check in the exporter.
                boundaries[owner][1].extend(ids)
            else:
                for i, (ring, ids) in enumerate(boundaries):
                    yield {"id": relation.get("id") + "-" + str(i), "tags": tags,
                           "geometry": [nodes[n] for n in ring], "holes": holes[i],
                           "relationMembers": ids}
