export type ActionStatus = "idle" | "loading" | "success" | "error";

export interface ActionState {
  status: ActionStatus;
  errorMessage: string | null;
}

export const INITIAL_ACTION_STATE: ActionState = {
  status: "idle",
  errorMessage: null,
};
