/* tslint:disable */
/* eslint-disable */

export function normalizeEmail(raw_email: string): string;

/**
 * `normalizeEmail` over the binary wire.
 */
export function normalizeEmailWire(len: number): number;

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

export function validateEmail(raw_email: string): string;

/**
 * `validateEmail` over the binary wire.
 */
export function validateEmailWire(len: number): number;
