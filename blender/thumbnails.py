"""Prepare web previews from the same interior stills used in the gallery."""
from pathlib import Path
from PIL import Image
root=Path(__file__).resolve().parents[1]
out=root/'public/thumbs'
out.mkdir(exist_ok=True)
for path in [*(root/'.work/thumbs').glob('*.png'),*(root/'public/renders').glob('*.png')]:
    photo=Image.open(path)
    photo.thumbnail((840,540),Image.Resampling.LANCZOS)
    photo.save(out/(path.stem+'.webp'),quality=87)
