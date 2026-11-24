/* tslint:disable */
/* eslint-disable */

export function normalizePhoneNumber(phone: string): string;

/**
 * `normalizePhoneNumber` over the binary wire.
 */
export function normalizePhoneNumberWire(len: number): number;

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

export function toFonntePhone(phone: string): string;

/**
 * `toFonntePhone` over the binary wire.
 */
export function toFonntePhoneWire(len: number): number;

export function toIpaymuPhone(phone: string): string;

/**
 * `toIpaymuPhone` over the binary wire.
 */
export function toIpaymuPhoneWire(len: number): number;
