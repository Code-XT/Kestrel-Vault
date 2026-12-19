// Test double: react-native-quick-crypto mirrors Node's crypto API.
const crypto = require('crypto');
const { Buffer } = require('buffer');
module.exports = { ...crypto, Buffer, default: crypto };
