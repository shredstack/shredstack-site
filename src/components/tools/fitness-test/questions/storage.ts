"use client";

/** The questionnaire's flow state on this device (ft.questionnaire.v1, D-091): ids and statuses only. Never sent. */
import { QUESTIONNAIRE_KEY, emptyFlow, parseFlow, type FlowState } from "@/lib/fitness-profile/questionnaire";

export function loadFlow(): FlowState {
  try {
    const raw = window.localStorage.getItem(QUESTIONNAIRE_KEY);
    return (raw && parseFlow(JSON.parse(raw))) || emptyFlow(new Date().toISOString());
  } catch {
    return emptyFlow(new Date().toISOString());
  }
}

export function saveFlow(flow: FlowState) {
  try {
    window.localStorage.setItem(QUESTIONNAIRE_KEY, JSON.stringify(flow));
  } catch {
    // Private mode or full storage: this visit still works.
  }
}
