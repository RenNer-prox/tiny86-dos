// Four-level x86-64 paging walker (48-bit canonical virtual addresses).
// Physical memory is supplied by the machine; this module owns translation and permissions.
const PAGE_MASK = 0xfffn;
const P = 1n, RW = 2n, US = 4n, ACCESSED = 1n << 5n, DIRTY = 1n << 6n;
const PS = 1n << 7n, NX = 1n << 63n, PAT_LARGE = 1n << 12n;

export class X64PageFault extends Error {
  constructor(address, reason, access) {
    super(`page fault (${reason}) at 0x${address.toString(16)} during ${access}`);
    this.name = 'X64PageFault';
    this.address = address;
    this.reason = reason;
    this.access = access;
  }
}

export class X64MMU {
  constructor({ readPhysicalU64, writePhysicalU64 = null, physicalAddressBits = 52, nxe = false, writeProtect = true } = {}) {
    if (typeof readPhysicalU64 !== 'function') throw new TypeError('readPhysicalU64 callback is required');
    if (writePhysicalU64 !== null && typeof writePhysicalU64 !== 'function') throw new TypeError('writePhysicalU64 must be a function');
    if (!Number.isInteger(physicalAddressBits) || physicalAddressBits < 32 || physicalAddressBits > 52) throw new RangeError('physicalAddressBits must be between 32 and 52');
    this.readPhysicalU64 = readPhysicalU64;
    this.writePhysicalU64 = writePhysicalU64;
    this.physicalAddressBits = BigInt(physicalAddressBits);
    this.physicalMask = ((1n << this.physicalAddressBits) - 1n) & ~PAGE_MASK;
    this.nxe = Boolean(nxe);
    this.writeProtect = Boolean(writeProtect);
    this.cr3 = 0n;
  }

  setCR3(value) {
    const cr3 = BigInt(value);
    if ((cr3 & PAGE_MASK) !== 0n || (cr3 & ~this.physicalMask & ~0xfffn) !== 0n) throw new RangeError('CR3 must be a page-aligned physical address');
    this.cr3 = cr3;
  }

  translate(linearAddress, { write = false, user = false, execute = false } = {}) {
    const va = BigInt(linearAddress);
    const access = execute ? 'execute' : write ? 'write' : 'read';
    const sign = (va >> 47n) & 1n;
    const upper = va >> 48n;
    if ((!sign && upper !== 0n) || (sign && upper !== 0xffffn)) throw new X64PageFault(va, 'non-canonical address', access);

    const indexes = [39n, 30n, 21n, 12n].map(shift => Number((va >> shift) & 0x1ffn));
    const shifts = [39n, 30n, 21n, 12n];
    let table = this.cr3 & this.physicalMask;
    let allowWrite = true, allowUser = true, allowExecute = true;

    for (let level = 0; level < 4; level++) {
      const entryAddress = table + BigInt(indexes[level]) * 8n;
      let entry;
      try { entry = BigInt(this.readPhysicalU64(entryAddress)); }
      catch { throw new X64PageFault(va, 'page-table access outside physical memory', access); }
      if ((entry & P) === 0n) throw new X64PageFault(va, 'not-present page', access);
      if (!this.nxe && (entry & NX) !== 0n) throw new X64PageFault(va, 'reserved NX bit set while NXE is disabled', access);
      if ((entry & 0x000ffffffffff000n & ~this.physicalMask) !== 0n) throw new X64PageFault(va, 'reserved physical-address bits set', access);

      allowWrite &&= (entry & RW) !== 0n;
      allowUser &&= (entry & US) !== 0n;
      allowExecute &&= (entry & NX) === 0n;

      if (this.writePhysicalU64 && (entry & ACCESSED) === 0n) {
        entry |= ACCESSED;
        this.writePhysicalU64(entryAddress, entry);
      }

      const large = (entry & PS) !== 0n;
      if (large && level === 0) throw new X64PageFault(va, 'reserved page-size bit in PML4 entry', access);
      if (large && (level === 1 || level === 2)) {
        const pageShift = shifts[level];
        const offsetMask = (1n << pageShift) - 1n;
        const addressBits = entry & this.physicalMask;
        if ((addressBits & offsetMask & ~PAT_LARGE) !== 0n) throw new X64PageFault(va, 'misaligned large-page address', access);
        if (write && this.writePhysicalU64 && (entry & DIRTY) === 0n) this.writePhysicalU64(entryAddress, entry | DIRTY);
        this.checkPermissions(va, access, { allowWrite, allowUser, allowExecute }, user);
        return { physicalAddress: (addressBits & ~offsetMask) | (va & offsetMask), pageSize: 1n << pageShift, writable: allowWrite, user: allowUser, executable: allowExecute };
      }

      if (level === 3) {
        if (write && this.writePhysicalU64 && (entry & DIRTY) === 0n) this.writePhysicalU64(entryAddress, entry | DIRTY);
        this.checkPermissions(va, access, { allowWrite, allowUser, allowExecute }, user);
        return { physicalAddress: (entry & this.physicalMask) | (va & PAGE_MASK), pageSize: 4096n, writable: allowWrite, user: allowUser, executable: allowExecute };
      }
      table = entry & this.physicalMask;
    }
    throw new X64PageFault(va, 'invalid page-table walk', access);
  }

  checkPermissions(va, access, permissions, user) {
    if (user && !permissions.allowUser) throw new X64PageFault(va, 'supervisor page access from user mode', access);
    if (access === 'write' && !permissions.allowWrite && (user || this.writeProtect)) throw new X64PageFault(va, 'write to read-only page', access);
    if (access === 'execute' && !permissions.allowExecute) throw new X64PageFault(va, 'execute-disabled page', access);
  }
}
