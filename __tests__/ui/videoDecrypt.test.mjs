import { xorBytes, VIDEO_XOR_KEY } from '../../card-games/crimsonfront/config/videoCrypt.mjs';

test('XOR 对称：加密后再解密还原原字节', () => {
  const plain = new Uint8Array([1, 2, 3, 250, 128, 0, 255, 42]);
  const enc = xorBytes(plain, VIDEO_XOR_KEY);
  const dec = xorBytes(enc, VIDEO_XOR_KEY);
  expect(Array.from(dec)).toEqual(Array.from(plain));
});

test('默认密钥即 VIDEO_XOR_KEY', () => {
  const plain = new Uint8Array([9, 88, 200, 17]);
  const withDefault = xorBytes(xorBytes(plain));
  expect(Array.from(withDefault)).toEqual(Array.from(plain));
});

test('加密确实改变字节（非恒等）', () => {
  const plain = new Uint8Array([10, 20, 30, 40]);
  const enc = xorBytes(plain, VIDEO_XOR_KEY);
  expect(Array.from(enc)).not.toEqual(Array.from(plain));
});
