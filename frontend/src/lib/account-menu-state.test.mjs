import test from "node:test";
import assert from "node:assert/strict";
import {
  initialAccountMenuState,
  reduceAccountMenuState,
} from "./account-menu-state.ts";

test("account menu opens sign out confirmation instead of signing out directly", () => {
  const opened = reduceAccountMenuState(initialAccountMenuState, {
    type: "toggle-menu",
  });
  const confirming = reduceAccountMenuState(opened, {
    type: "request-sign-out",
  });

  assert.deepEqual(confirming, {
    isMenuOpen: false,
    isSignOutConfirmationOpen: true,
  });
});

test("account menu can cancel sign out confirmation", () => {
  const confirming = reduceAccountMenuState(initialAccountMenuState, {
    type: "request-sign-out",
  });

  assert.deepEqual(
    reduceAccountMenuState(confirming, { type: "cancel-sign-out" }),
    initialAccountMenuState,
  );
});
