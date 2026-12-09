"""Master Blender builder for Grand Theft Imperial (South Kensington SW7)."""
import os
import sys

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

import build_imperial_world
import build_vehicles_imperial
import build_characters_imperial

build_imperial_world.main()
build_vehicles_imperial.main()
build_characters_imperial.main()
print("=== ALL IMPERIAL COLLEGE BLENDER ASSETS BUILT ===")
