# Adaptive Generative Visual Memory

A research prototype and command-line tool that stores still images as small generative programs instead of pixels.

## Install

```sh
uv tool install https://github.com/ZSturman/Adaptive-Generative-Visual-Memory/releases/download/v0.1.0/agvm-0.1.0-py3-none-any.whl
# or
pipx install https://github.com/ZSturman/Adaptive-Generative-Visual-Memory/releases/download/v0.1.0/agvm-0.1.0-py3-none-any.whl
```

```sh
agvm encode photo.png
agvm render memories/photo.json --size 512x512
agvm gallery --samples sample_images --memories memories -o gallery.png
```

Free and MIT licensed. Local only: NumPy and Pillow, with no API keys, network access or pretrained models. 70 automated tests.
