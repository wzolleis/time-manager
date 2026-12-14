-- Einstellung „Wochenende überspringen“ (features/changes/today-report-skip-weekend.md), ohne Historie wie
-- „Action Bar“. Die ID steht in shared/user-setting.ts.
INSERT INTO `user_settings` (`id`, `name`, `description`, `type`, `unit`, `default_value`, `valid_from_unit`)
VALUES ('fb26ccb5-8bec-4099-8670-4250353ff2cb', 'Wochenende überspringen', 'Beim Blättern im Tagesbericht Samstage und Sonntage ohne Buchungen überspringen', 'boolean', NULL, 'true', 'immediately');
