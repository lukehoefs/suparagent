// The colours a client can wear on the Clients page (components/ClientsApp.tsx): its initials tile in
// the list and the header. The backend saves a client's colour as #rrggbb (backend/app/routers/
// clients.py checks it), so these are hex values, not var() references: the ten agent identity
// colours, in slot order, as app/globals.css declares them (--identity-1 .. --identity-10;
// lib/client-swatches.test.mjs keeps the two in step). White initials hold 4.5:1 on each, which the
// old sky and amber swatches did not.
import { identityIndex } from "./identity.ts";

export const CLIENT_SWATCHES = [
  "#42454a",
  "#008078",
  "#006574",
  "#923e8d",
  "#5f7390",
  "#9b2252",
  "#76675a",
  "#0a5641",
  "#58277c",
  "#044d6a",
] as const;

/** A new client's colour, picked from its id as an agent's is, so new clients do not all match. */
export function swatchFor(id: string): string {
  return CLIENT_SWATCHES[identityIndex(id) % CLIENT_SWATCHES.length];
}
