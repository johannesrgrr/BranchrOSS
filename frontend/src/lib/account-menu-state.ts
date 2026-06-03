export type AccountMenuState = {
  isMenuOpen: boolean;
  isSignOutConfirmationOpen: boolean;
};

export type AccountMenuAction =
  | { type: "toggle-menu" }
  | { type: "close-menu" }
  | { type: "request-sign-out" }
  | { type: "cancel-sign-out" };

export const initialAccountMenuState: AccountMenuState = {
  isMenuOpen: false,
  isSignOutConfirmationOpen: false,
};

export function reduceAccountMenuState(
  state: AccountMenuState,
  action: AccountMenuAction,
): AccountMenuState {
  switch (action.type) {
    case "toggle-menu":
      return {
        isMenuOpen: !state.isMenuOpen,
        isSignOutConfirmationOpen: false,
      };
    case "close-menu":
      return {
        ...state,
        isMenuOpen: false,
      };
    case "request-sign-out":
      return {
        isMenuOpen: false,
        isSignOutConfirmationOpen: true,
      };
    case "cancel-sign-out":
      return initialAccountMenuState;
  }
}
