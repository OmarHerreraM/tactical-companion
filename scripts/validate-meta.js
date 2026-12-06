#!/usr/bin/env node
'use strict';

// Valida data/meta.json. Lo usa la CI en cada pull request y puedes correrlo tú:
//   node scripts/validate-meta.js

const fs = require('fs');
const path = require('path');
const { validate } = require('../server/meta-schema');

const file = process.argv[2] || path.join(__dirname, '..', 'data', 'meta.json');
let meta;
try {
  meta = JSON.parse(fs.readFileSync(file, 'utf8'));
} catch (e) {
  console.error('✗ ' + file + ' no es JSON válido: ' + e.message);
  process.exit(1);
}

const errors = validate(meta);
if (errors.length) {
  console.error('✗ ' + file + ' tiene ' + errors.length + ' error(es):');
  errors.forEach(function (e) { console.error('  - ' + e); });
  process.exit(1);
}
console.log('✓ ' + file + ' es válido: ' + meta.weapons.length + ' armas, actualizado ' + meta.updated);
