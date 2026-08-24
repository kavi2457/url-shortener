const ALPHABET = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
const BASE = ALPHABET.length; // 62

function encodeBase62(num) {
  if (num === 0) return ALPHABET[0];
  let result = '';
  let n = BigInt(num);
  const base = BigInt(BASE);
  while (n > 0n) {
    result = ALPHABET[Number(n % base)] + result;
    n = n / base;
  }
  return result;
}

module.exports = { encodeBase62 };