"""Run with python3 -B -m unittest discover -s tools/course-twin-blender."""
import unittest
import xml.etree.ElementTree as ET

from water_polygons import water_relations


class WaterRelationsTest(unittest.TestCase):
    def setUp(self):
        self.root = ET.Element("osm")
        self.relation = ET.SubElement(self.root, "relation", id="7")
        ET.SubElement(self.relation, "tag", k="type", v="multipolygon")
        ET.SubElement(self.relation, "tag", k="natural", v="water")
        self.nodes = {str(i): {"lon": x, "lat": y} for i, (x, y) in enumerate([
            (0, 0), (6, 0), (6, 5), (0, 5), (1, 2), (3, 4), (3, 2),
            (10, 0), (11, 5), (13, 0)
        ])}

    def way(self, name, refs, role="outer"):
        way = ET.SubElement(self.root, "way", id=name)
        ET.SubElement(self.relation, "member", type="way", ref=name, role=role)
        for ref in refs:
            ET.SubElement(way, "nd", ref=str(ref))

    def ponds(self):
        return list(water_relations(self.root, self.nodes))

    def test_joins_reversed_ways_and_assigns_only_own_islands(self):
        self.way("a", [0, 1, 2])
        self.way("b", [0, 3, 2])
        self.way("c", [7, 8, 9, 7])
        self.way("d", [4, 5, 6, 4], "inner")
        east, west = self.ponds()
        self.assertEqual(east["relationMembers"], ["c"])
        self.assertEqual(east["holes"], [])
        self.assertCountEqual(west["relationMembers"], ["a", "b", "d"])
        self.assertEqual(len(west["geometry"]), 5)
        self.assertEqual(west["geometry"][0], west["geometry"][-1])
        self.assertEqual(len(west["holes"]), 1)

    def test_does_not_invent_a_bank_or_flood_a_partial_island(self):
        self.way("a", [0, 1, 2])
        self.assertEqual(self.ponds(), [])
        self.way("b", [2, 3, 0])
        self.way("d", [4, 5, 7, 4], "inner")
        self.assertEqual(self.ponds(), [])
        del self.nodes["7"]
        self.assertEqual(self.ponds(), [])
