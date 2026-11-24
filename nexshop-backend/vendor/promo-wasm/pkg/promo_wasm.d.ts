/* tslint:disable */
/* eslint-disable */

export function buildDiscountedIpaymuItems(items: string, discount_amount: string): string;

/**
 * `buildDiscountedIpaymuItems` over the binary wire.
 */
export function buildDiscountedIpaymuItemsWire(len: number): number;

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
