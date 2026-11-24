/* tslint:disable */
/* eslint-disable */

export function bulatkanRupiah(nilai: string): string;

/**
 * `bulatkanRupiah` over the binary wire.
 */
export function bulatkanRupiahWire(len: number): number;

export function hitungHargaReseller(harga_jual: string, harga_beli: string, persen: string): string;

/**
 * `hitungHargaReseller` over the binary wire.
 */
export function hitungHargaResellerWire(len: number): number;

export function lantaiHargaReseller(harga_beli: string): string;

/**
 * `lantaiHargaReseller` over the binary wire.
 */
export function lantaiHargaResellerWire(len: number): number;

/**
 * The address of an argument buffer of `len` bytes.
 */
export function rustAnythingWireIn(len: number): number;

/**
 * This module's memory, where `index.cjs` reads and writes the wire buffers.
 */
export function rustAnythingWireMemory(): any;

/**
 * The address of the last result.
 */
export function rustAnythingWireOut(): number;
