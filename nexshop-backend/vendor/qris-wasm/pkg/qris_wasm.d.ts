/* tslint:disable */
/* eslint-disable */

export function bacaNominal(payload: string): string;

/**
 * `bacaNominal` over the binary wire.
 */
export function bacaNominalWire(len: number): number;

export function bikinQrisDinamis(payload_statis: string, nominal: string): string;

/**
 * `bikinQrisDinamis` over the binary wire.
 */
export function bikinQrisDinamisWire(len: number): number;

export function crc16(str: string): string;

/**
 * `crc16` over the binary wire.
 */
export function crc16Wire(len: number): number;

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

export function validasiQris(payload: string): string;

/**
 * `validasiQris` over the binary wire.
 */
export function validasiQrisWire(len: number): number;
