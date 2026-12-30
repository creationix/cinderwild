"""Portable little-endian float32 weights without a NumPy dependency."""
from array import array
import sys


def floats(tensor):
    values = array("f", tensor.flatten().tolist())
    if sys.byteorder != "little":
        values.byteswap()
    return values.tobytes()
