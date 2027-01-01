# Adaptive Generative Visual Memory

Redraw a photo as a small program of shapes, then let it fade. Fine detail goes first, broad color and layout last.

**[Try it in your browser](https://zsturman.github.io/Adaptive-Generative-Visual-Memory/)**. It works on phones and computers, with nothing to install. Your pictures are not uploaded.

![A photo of a coffee cup, the same photo redrawn with 159 shapes, and versions with 48 and 7 shapes left](/projects/agvm_fc76b462-5675-53c8-883d-4bc93325902d/images/how-it-works-v17a9f83c-optimized.webp)

## How it works

1. **Redraw.** AGVM paints a soft color background and covers it with ellipses, triangles, rectangles and soft blobs until it resembles the photo. That list of shapes is called a *memory*.
2. **Forget.** It ranks the shapes by how much of the picture each one restores, and removes the least useful first. The others change color a little to stand in for them.
3. **Draw again.** Whatever is left can be drawn at any size. A memory is plain text, so you can also read it, change it and name its parts.

## What it is for

- **Making something:** shape versions of photos, and animations that slowly fade to one color.
- **Exploring a question:** how much of a picture can go before you no longer know what it shows?
- **Building on it:** a Python library and an open file format.

**Status: research project, version 0.3.0** ([what changed](https://github.com/ZSturman/Adaptive-Generative-Visual-Memory/releases/tag/v0.3.0)). It is not an image compressor and not a model of human memory.

## Your first minute

Open the [demo](https://zsturman.github.io/Adaptive-Generative-Visual-Memory/), pick *Astronaut*, *Cat* or *Coffee*, and drag the strip under the pictures to the right. Then use your own photo with *Choose a picture*. The first time, that loads about 10 MB.

### iPhone and iPad

*Choose a picture* offers your photo library, the camera and Files. HEIC photos work. When you save, Safari asks whether to download, and the file goes to Downloads in the Files app. To move a picture to Photos, open it there, tap Share, then Save Image.

### Android

In Chrome, *Choose a picture* offers your photos, and *Take a photo* opens the camera. Use JPEG or PNG; HEIC photos do not open there. Saved files are in Downloads.

### Mac, Windows and Linux

The demo works here too, and you can drop a photo anywhere on the page. For animations, many pictures or Python, install the command-line tool. It needs Python 3.10 or newer.

On a Mac or Linux:

```sh
python3 -m venv .venv
source .venv/bin/activate
pip install agvm
```

On Windows, in PowerShell:

```powershell
py -m venv .venv
.venv\Scripts\Activate.ps1
pip install agvm
```

If you use pipx, `pipx install agvm` does the same in one line.

Then put a photo in the folder and use its name:

```sh
agvm forget photo.jpg -o photo.gif                     # watch it fade
agvm encode photo.jpg -o photo.json                    # photo to shapes
agvm render photo.json --size 1600x1200 -o big.png     # draw it at any size
agvm decay photo.json --strength 0.5 -o half.json      # forget half
```

The [getting started guide](https://github.com/ZSturman/Adaptive-Generative-Visual-Memory/blob/main/docs/GETTING_STARTED.md) has an example photo, every step, and help when something goes wrong.

## What the tests show

- An image-recognition model could pick out the right photo from a detailed rendering 96% of the time, over 28 photos.
- Forgetting the least important shapes first keeps the subject longer than forgetting at random.
- A plain blur with the same error keeps the subject recognizable for longer than forgetting by shapes. So this is a visual style, not the best way to keep meaning.
- **Experimental:** version 0.3.0 adds six other ways to forget. Losing focus helped two vision models name the subject more often than removing shapes, 47% against 31% over 84 photos at the same error. Plain blur reached 62%. Removing shapes stays the default.
- No people have been tested yet. A small study is planned.

## Tested devices and known limits

- **Real devices:** the demo passes its required checks on an iPhone 16 Pro Max and an iPad Pro in Safari, with the camera, the photo library, and JPEG, PNG and HEIC photos up to 48 megapixels.
- **Android:** tested on an emulator only, not yet on a real phone.
- **Computers:** the demo passes its checks in Chrome, Firefox and the engine of Safari. The Python package is tested on macOS, Windows and Linux.
- **Quality:** the drawings are deliberately rough. A WebP file of the same size looks far better.

Methods and full results are in the [repository](https://github.com/ZSturman/Adaptive-Generative-Visual-Memory). The package is on [PyPI](https://pypi.org/project/agvm/).

Free and MIT licensed. The tool runs locally with NumPy and Pillow only.
