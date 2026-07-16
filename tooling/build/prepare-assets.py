#!/usr/bin/env python3
"""由 title_splash 派生安装器装饰图（居中裁剪 cover）：
- DMG 背景: 660x400 PNG
- NSIS 头图: 150x57 BMP
- NSIS 侧图: 164x314 BMP
用法: python3 tooling/build/prepare-assets.py <source_image>
输出到脚本所在的 tooling/build/ 目录。
"""
from PIL import Image
import os
import sys

SRC = sys.argv[1] if len(sys.argv) > 1 else 'assets/title_splash.png'
OUT_DIR = os.path.dirname(os.path.abspath(__file__))

def cover_resize(img, tw, th):
    w, h = img.size
    scale = max(tw / w, th / h)
    nw, nh = int(w * scale + 0.5), int(h * scale + 0.5)
    resized = img.resize((nw, nh), Image.LANCZOS)
    left = (nw - tw) // 2
    top = (nh - th) // 2
    return resized.crop((left, top, left + tw, top + th))

def main():
    img = Image.open(SRC).convert('RGB')
    cover_resize(img, 660, 400).save(os.path.join(OUT_DIR, 'dmg-background.png'), 'PNG')
    cover_resize(img, 150, 57).save(os.path.join(OUT_DIR, 'nsis-header.bmp'), 'BMP')
    cover_resize(img, 164, 314).save(os.path.join(OUT_DIR, 'nsis-sidebar.bmp'), 'BMP')
    print('Installer decoration assets generated in tooling/build/')

if __name__ == '__main__':
    main()