import zlib, struct
G = {'D':['110','101','101','101','110'],'L':['100','100','100','100','111'],'S':['111','100','111','001','111']}
def png(n, path):
    cell = n // 16
    x0 = (n - cell*11)//2; y0 = (n - cell*5)//2
    rows = []
    for y in range(n):
        r = bytearray([0])
        for x in range(n):
            cx, cy = (x-x0)//cell, (y-y0)//cell
            on = 0 <= cx < 11 and 0 <= cy < 5 and cx % 4 < 3 and G['DLS'[cx//4]][cy][cx % 4] == '1'
            r += bytes((11,31,58) if on else (133,206,209))
        rows.append(bytes(r))
    def ch(t, d): return struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t+d))
    open(path,'wb').write(b'\x89PNG\r\n\x1a\n' + ch(b'IHDR', struct.pack('>IIBBBBB', n, n, 8, 2, 0, 0, 0)) + ch(b'IDAT', zlib.compress(b''.join(rows), 9)) + ch(b'IEND', b''))
for s in (180, 192, 512): png(s, 'icons/icon-%d.png' % s)
