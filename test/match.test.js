'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { bestMatch } = require('../src/match');

const list = [{ name: 'Portal 2' }, { name: 'Portal' }, { name: 'The Witcher 3: Wild Hunt' }];

test('prefers an exact name', () => assert.strictEqual(bestMatch('portal', list).name, 'Portal'));
test('accepts a long prefix', () => assert.strictEqual(bestMatch('The Witcher 3', list).name, list[2].name));
test('rejects unclear names', () => assert.strictEqual(bestMatch('game', list), null));
