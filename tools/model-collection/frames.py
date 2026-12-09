"""Frame checks shared by the renderers and the stager (plain Python, no Blender needed)."""
from pathlib import Path

PNG_SIGNATURE = b'\x89PNG\r\n\x1a\n'
PNG_END = b'\x00\x00\x00\x00IEND\xaeB`\x82'  # zero-length IEND chunk with its CRC


def png_complete(path: Path) -> bool:
    """True only for a PNG that was written to the end: signature at the start, IEND at the end.

    A frame cut off by a killed render keeps its signature but loses the IEND chunk, so it is
    rendered again instead of being kept as finished.
    """
    try:
        size = path.stat().st_size
        if size < len(PNG_SIGNATURE) + len(PNG_END):
            return False
        with open(path, 'rb') as f:
            if f.read(len(PNG_SIGNATURE)) != PNG_SIGNATURE:
                return False
            f.seek(size - len(PNG_END))
            return f.read() == PNG_END
    except OSError:
        return False
