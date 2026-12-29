# Adaptive Generative Visual Memory

A command-line tool, Python library and [browser demo](https://zsturman.github.io/Adaptive-Generative-Visual-Memory/) that redraw a photo as a small program of shapes. The program can be drawn again at any size, edited, labeled and gradually forgotten: detail goes first, broad color and layout last.

**Status: alpha research project.** It is not an image compressor and not a model of human memory.

## Install

Version 0.2.0a1, from GitHub:

```sh
pipx install git+https://github.com/ZSturman/Adaptive-Generative-Visual-Memory@620e872
```

```sh
agvm forget photo.jpg -o photo.gif             # watch it fade
agvm encode photo.jpg -o photo.json            # picture to shapes
agvm render photo.json --size 1600x1200        # draw it at any size
```

## What the tests show

- An image-recognition model could pick out the right photo from a detailed rendering 96% of the time, over 28 photos.
- Forgetting the least important shapes first keeps the subject longer than forgetting at random.
- A plain blur with the same error keeps the subject recognizable for longer than forgetting by shapes. So this is a visual style, not the best way to keep meaning.
- No people have been tested yet. A small study is planned.

Methods and full results are in the [repository](https://github.com/ZSturman/Adaptive-Generative-Visual-Memory).

Free and MIT licensed. The tool runs locally with NumPy and Pillow only, and pictures in the demo are not uploaded.
