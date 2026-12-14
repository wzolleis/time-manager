-- „Wochenende überspringen“ gilt auch im Wochenbericht (features/changes/weekly-report-skip-weekend.md)
UPDATE `user_settings` SET `description` = 'Samstage und Sonntage ohne Buchungen beim Blättern im Tagesbericht und im Wochenbericht überspringen' WHERE `id` = 'fb26ccb5-8bec-4099-8670-4250353ff2cb';
