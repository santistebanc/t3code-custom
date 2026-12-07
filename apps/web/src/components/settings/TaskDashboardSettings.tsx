/**
 * Settings section for the task dashboard address that turns on task link cards in chat.
 *
 * Takes: the scoped server settings. Gives: a text field that saves `taskDashboardUrl`. It hides
 * when a connected server cannot read tasks or when a project scope is selected.
 */
import { useRef } from "react";
import { useGT } from "gt-react";

import { Input } from "../ui/input";
import { SettingResetButton, SettingsRow, SettingsSection } from "./settingsLayout";
import { useSettingsScope } from "./SettingsScopeContext";
import { useSearchableSetting } from "./settingsSearch";
import {
  useScopedSettings,
  useScopedSettingsMixed,
  useUpdateScopedSettings,
} from "./useScopedSettings";

export function TaskDashboardSettings() {
  const setting = useSearchableSetting();
  const gt = useGT();
  const { connectedEnvironments, targets, scope } = useSettingsScope();
  const settings = useScopedSettings();
  const updateSettings = useUpdateScopedSettings();
  const mixed = useScopedSettingsMixed(["taskDashboardUrl"]);
  const edited = useRef(false);
  if (
    scope.kind === "project" ||
    scope.kind === "checkout" ||
    connectedEnvironments.some(
      (environment) => environment.serverConfig?.environment.capabilities.taskLinks !== true,
    )
  )
    return null;
  const scopeKey = targets.map((target) => target.environmentId).join(",");

  return (
    <SettingsSection id="task-dashboard" title={gt("Task dashboard")}>
      <SettingsRow
        {...setting("task-dashboard-url")}
        description={gt(
          "Address of a task dashboard. Chat links to a task there, such as https://tasks.example.com/#task-12, show a card with the task's title, status and summary when you point at them. Leave empty to turn the cards off.",
        )}
        serverScoped
        settingKeys={["taskDashboardUrl"]}
        resetAction={
          mixed || settings.taskDashboardUrl !== "" ? (
            <SettingResetButton
              ariaLabel={gt("Clear the task dashboard address")}
              onClick={() => updateSettings({ taskDashboardUrl: "" })}
            />
          ) : null
        }
        control={
          <Input
            key={`${scopeKey}:${mixed}:${settings.taskDashboardUrl}`}
            aria-label={gt("Task dashboard address")}
            type="url"
            autoCapitalize="none"
            spellCheck={false}
            placeholder={mixed ? gt("Mixed") : "https://tasks.example.com"}
            defaultValue={mixed ? "" : settings.taskDashboardUrl}
            onChange={() => {
              edited.current = true;
            }}
            onBlur={(event) => {
              const value = event.target.value.trim();
              if (edited.current && (mixed || value !== settings.taskDashboardUrl))
                updateSettings({ taskDashboardUrl: value });
              edited.current = false;
            }}
          />
        }
      />
    </SettingsSection>
  );
}
