const dictionary =
  '6700.6b63.5b97 7b2c.4e00 9876.7ea7 6781.54c1 7edd.4f73 56fd.5bb6.7ea7 552f.4e00 31.30.30.25 7edd.5bf9 517b.80c3 964d.8840.538b 7f8e.5bb9.517b.989c 6297.764c 6cbb.75c5 5ef6.5e74.76ca.5bff 589e.5f3a.514d.75ab.529b 51cf.80a5 4fdd.5065 7597.6548 8c03.7406.80a0.80c3 6700.597d 6700.4f73 6700.5f3a 6700.4f18 6700.7f8e 6700.9ad8 6700.4f4e 6700.53d7.6b22.8fce 6700.706b 6700.9999 6700.4fbf.5b9c 6700.8d35 6700.9c9c 6700.68d2 6700.5730.9053 6700.5212.7b97 9996.9009 7b2c.31 4e4b.738b 65e0.654c 9876.5c16 5929.82b1.677f 72ec.5bb6 5168.7f51.9996 767e.5206.4e4b.767e 964d.7cd6 964d.8840.7cd6 964d.8840.8102 6297.8870 6392.6bd2 6cbb.7597 9884.9632.75be.75c5 63d0.9ad8.514d.75ab.529b 514d.75ab.529b 517b.751f 8865.8840 8865.80be 7626.8eab 7f8e.767d 795b.6e7f 5065.80c3 52a9.6d88.5316 5305.6cbb 6e.6f.31'
    .split(' ')
    .map((word) =>
      String.fromCodePoint(
        ...word.split('.').map((code) => parseInt(code, 16)),
      ),
    )
export function complianceGuard(...parts) {
  const plain = parts
    .join('')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}%]/gu, '')
  return !dictionary.some((word) => plain.includes(word))
}
