import test from 'node:test';
import assert from 'node:assert/strict';
import { X64MMU, X64PageFault } from '../src/x86_64/paging.js';

function fixture() {
  const ram = new Uint8Array(0x10000);
  const read = a => {
    const p = Number(a);
    if (p < 0 || p + 8 > ram.length) throw new RangeError('outside RAM');
    let v = 0n; for (let i = 0; i < 8; i++) v |= BigInt(ram[p + i]) << BigInt(i * 8);
    return v;
  };
  const write = (a, v) => {
    const p = Number(a);
    if (p < 0 || p + 8 > ram.length) throw new RangeError('outside RAM');
    for (let i = 0; i < 8; i++) ram[p + i] = Number((v >> BigInt(i * 8)) & 255n);
  };
  const map = (address, value) => write(BigInt(address), value);
  // PML4 0x1000 -> PDPT 0x2000 -> PD 0x3000 -> PT 0x4000 -> frame 0x8000
  map(0x1000, 0x2000n | 7n); map(0x2000, 0x3000n | 7n);
  map(0x3000, 0x4000n | 7n); map(0x4000, 0x8000n | 7n);
  const mmu = new X64MMU({ readPhysicalU64: read, writePhysicalU64: write, nxe: true });
  mmu.setCR3(0x1000n);
  return { mmu, read };
}

test('translates a four-level 4 KiB mapping and preserves page offset', () => {
  const { mmu } = fixture();
  const result = mmu.translate(0x123n);
  assert.equal(result.physicalAddress, 0x8123n);
  assert.equal(result.pageSize, 4096n);
  assert.equal(result.writable, true);
});

test('sets accessed and dirty bits when an update callback is supplied', () => {
  const { mmu, read } = fixture();
  mmu.translate(0x123n, { write: true });
  assert.ok((read(0x1000n) & (1n << 5n)) !== 0n);
  assert.ok((read(0x4000n) & (1n << 6n)) !== 0n);
});

test('supports 2 MiB large pages', () => {
  const ram = new Uint8Array(0x10000);
  const write = (a, v) => { for (let i = 0; i < 8; i++) ram[Number(a) + i] = Number((v >> BigInt(i * 8)) & 255n); };
  const read = a => { let v = 0n; for (let i = 0; i < 8; i++) v |= BigInt(ram[Number(a) + i]) << BigInt(i * 8); return v; };
  write(0x1000n, 0x2007n); write(0x2000n, 0x3007n); write(0x3000n, 0x800000n | 0x87n);
  const mmu = new X64MMU({ readPhysicalU64: read }); mmu.setCR3(0x1000n);
  assert.equal(mmu.translate(0x12345n).physicalAddress, 0x812345n);
  assert.equal(mmu.translate(0x12345n).pageSize, 2n * 1024n * 1024n);
});

test('raises a page fault for absent and non-canonical mappings', () => {
  const { mmu } = fixture();
  assert.throws(() => mmu.translate(0x400000000000n), X64PageFault);
  assert.throws(() => mmu.translate(0x0000800000000000n), e => e instanceof X64PageFault && e.reason === 'non-canonical address');
});

test('enforces supervisor and read-only permissions', () => {
  const { mmu } = fixture();
  // Clear user and writable bits at the leaf.
  const originalRead = mmu.readPhysicalU64;
  mmu.readPhysicalU64 = a => a === 0x4000n ? 0x8001n : originalRead(a);
  assert.throws(() => mmu.translate(0x123n, { user: true }), e => e instanceof X64PageFault && e.reason.includes('user mode'));
  assert.throws(() => mmu.translate(0x123n, { write: true }), e => e instanceof X64PageFault && e.reason.includes('read-only'));
});
