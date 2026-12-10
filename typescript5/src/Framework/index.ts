/** The framework every language implements: its schemas (`Model`), the entities a tree declares (`Definitions`), and
 * its errors. `Syntax`, the 0.3 node machinery, is set aside while the port replaces it, and is imported by path only.
 * See mbse-basis [CAP-084: program trees as data](../../../../mbse-basis/docs/capabilities/CAP-084.md). */

export * as Definitions from "./Definitions.js";
export * as Errors from "./Errors.js";
export * as Model from "./Model.js";
