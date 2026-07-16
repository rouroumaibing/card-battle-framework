#!/usr/bin/env python3
"""
从源图自动裁剪生成各尺寸图标（参数化输出路径）
- ICO: 16/32/48/64/128/256（Windows）
- ICNS: 多尺寸（Mac）
- PNG: 256x256
- 侧边栏图标: 32x32
- 顶部栏图标: 24x24
用法: python3 framework/desktop/icon-gen.py <source_image> <output_dir>
"""
from PIL import Image
import os
import sys
import subprocess

SOURCE = sys.argv[1] if len(sys.argv) > 1 else "app_icon.png"
OUT_DIR = sys.argv[2] if len(sys.argv) > 2 else "icons"
ICON_SIZES = [16, 32, 48, 64, 128, 256]
ICNS_SIZES = [16, 32, 64, 128, 256, 512, 1024]
SIDEBAR_SIZE = 32
TOPBAR_SIZE = 24

def generate_icons():
    img = Image.open(SOURCE)

    os.makedirs(OUT_DIR, exist_ok=True)

    ico_images = []
    for size in ICON_SIZES:
        resized = img.resize((size, size), Image.LANCZOS)
        ico_images.append(resized)
    ico_images[-1].save(os.path.join(OUT_DIR, 'icon.ico'), format='ICO',
                        append_images=ico_images[:-1],
                        sizes=[(s, s) for s in ICON_SIZES])

    icns_temp = os.path.join(OUT_DIR, 'icon.iconset')
    os.makedirs(icns_temp, exist_ok=True)
    for size in ICNS_SIZES:
        resized = img.resize((size, size), Image.LANCZOS)
        resized.save(os.path.join(icns_temp, f'icon_{size}x{size}.png'))
        if size <= 512:
            resized.save(os.path.join(icns_temp, f'icon_{size}x{size}@2x.png'))

    subprocess.run(['iconutil', '-c', 'icns', icns_temp], check=True)

    import shutil
    shutil.rmtree(icns_temp, ignore_errors=True)

    img.resize((SIDEBAR_SIZE, SIDEBAR_SIZE), Image.LANCZOS).save(os.path.join(OUT_DIR, 'sidebar.png'))

    img.resize((TOPBAR_SIZE, TOPBAR_SIZE), Image.LANCZOS).save(os.path.join(OUT_DIR, 'topbar.png'))

    img.resize((256, 256), Image.LANCZOS).save(os.path.join(OUT_DIR, 'icon.png'))

    print(f"Icons generated successfully in {OUT_DIR}/")

if __name__ == '__main__':
    generate_icons()