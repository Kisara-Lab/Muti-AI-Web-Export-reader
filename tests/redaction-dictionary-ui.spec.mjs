import {test, expect} from '@playwright/test';
import {pathToFileURL} from 'node:url';
import path from 'node:path';

const viewerUrl = pathToFileURL(path.resolve('viewer.html')).href;

test('redaction dictionary UI supports pack toggles, TXT import, zero-leakage allowlist, and opt-in persistence', async ({page}) => {
  await page.goto(viewerUrl);
  await page.evaluate(async () => {
    const conv = {
      uuid: 'dict-ui-1',
      name: 'Dictionary UI Test',
      chat_messages: [{
        uuid: 'm1',
        sender: 'human',
        content: [{
          type: 'text',
          text: [
            'DEEPSEEK_API_KEY=synth_secret_987',
            'host: api.staging.internal',
            '身份证号: 110101199001011234_synth',
            'codename: CustomSecretOmega'
          ].join('\n')
        }]
      }]
    };
    await ingestData(JSON.stringify([conv]), [], null, [], {textContent: ''});
    await openConv('dict-ui-1');
    void redactionDialog(currentConv);
  });

  const modal = page.locator('#redaction-modal');
  await expect(modal.locator('.redaction-dict')).toBeVisible();
  await expect(modal.locator('[data-pack]')).toHaveCount(3);
  await expect(modal.locator('.redaction-status')).toContainText('将替换数量: 2');
  await expect(modal.locator('[data-action="export"]')).toBeEnabled();

  // Enable pii_personal pack -> 3 findings
  await modal.locator('[data-pack="pii_personal"]').click();
  await expect(modal.locator('.redaction-status')).toContainText('将替换数量: 3');

  // Import TXT dictionary -> 4 findings
  await modal.locator('.redaction-dict input[type="file"]').setInputFiles({
    name: 'secrets.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('# custom list\nCustomSecretOmega\n', 'utf8')
  });
  await expect(modal.locator('.redaction-dict-stats')).toContainText('已导入: 1');
  await expect(modal.locator('.redaction-status')).toContainText('将替换数量: 4');

  // Ignore first finding via zero-leakage allowlist -> 3 findings
  await modal.locator('.redaction-allow-btn').first().click();
  await expect(modal.locator('.redaction-allow-chip')).toContainText('白名单已忽略: 1');
  await expect(modal.locator('.redaction-status')).toContainText('将替换数量: 3');

  // Enable opt-in persistence, close, reopen and verify restoration
  await modal.locator('.redaction-persist-label input[type="checkbox"]').check();
  await expect(modal.locator('.redaction-persist-warn')).toBeVisible();
  await expect(modal.locator('.redaction-persist-warn')).toContainText('localStorage');
  await page.keyboard.press('Escape');
  await expect(modal).toBeHidden();

  await page.evaluate(() => { void redactionDialog(currentConv); });
  await expect(modal.locator('.redaction-dict-stats')).toContainText('已导入: 1');
  await expect(modal.locator('.redaction-allow-chip')).toContainText('白名单已忽略: 1');
  await expect(modal.locator('.redaction-status')).toContainText('将替换数量: 3');

  // Clear saved data -> resets to defaults and clears localStorage
  await modal.locator('[data-action="clear-saved"]').click();
  await expect(modal.locator('.redaction-dict-stats')).toContainText('已导入: 0');
  await expect(modal.locator('.redaction-status')).toContainText('将替换数量: 2');
  const persisted = await page.evaluate(() => localStorage.getItem('cv-redaction-persist'));
  expect(persisted).toBeNull();

  // Verify one-click scenario presets
  await expect(modal.locator('[data-preset="balanced"]')).toHaveAttribute('aria-pressed', 'true');
  await modal.locator('[data-preset="archive"]').click();
  await expect(modal.locator('[data-preset="archive"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(modal.locator('[data-action="strength"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(modal.locator('[data-pack="pii_personal"]')).toHaveAttribute('aria-pressed', 'true');
  await modal.locator('[data-preset="balanced"]').click();
  await expect(modal.locator('[data-preset="balanced"]')).toHaveAttribute('aria-pressed', 'true');
});

test('opt-in local persistence reverts checkbox and shows error banner on storage quota failure (#43)', async ({page}) => {
  await page.goto(viewerUrl);
  await page.evaluate(async () => {
    const conv = {
      uuid: 'dict-ui-quota',
      name: 'Quota Test',
      chat_messages: [{uuid: 'm1', sender: 'human', content: [{type: 'text', text: 'ordinary text'}]}]
    };
    await ingestData(JSON.stringify([conv]), [], null, [], {textContent: ''});
    await openConv('dict-ui-quota');
    Object.defineProperty(Storage.prototype, 'setItem', {
      configurable: true,
      value() { throw new DOMException('Quota exceeded', 'QuotaExceededError'); }
    });
    void redactionDialog(currentConv);
  });
  const modal = page.locator('#redaction-modal');
  const cb = modal.locator('.redaction-persist-label input[type="checkbox"]');
  await expect(cb).toBeVisible();
  await cb.click();
  await expect(cb).not.toBeChecked();
  await expect(modal.locator('.redaction-persist-warn')).toHaveClass(/is-error/);
  await expect(modal.locator('.redaction-persist-warn')).toBeVisible();
  await modal.locator('[data-action="clear-saved"]').click();
  await expect(modal.locator('.redaction-persist-warn')).toBeHidden();
});
