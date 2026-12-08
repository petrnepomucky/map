# Nasazení do Google (jednorázově, cca 15 minut)

Potřebujete: firemní účet `@psas.cz` s právem upravovat tabulku **Provozovny**.

## 1. Vložení kódu
1. Otevřete tabulku **Provozovny** → **Rozšíření → Apps Script**.
2. V levém panelu ⚙ **Nastavení projektu** → zaškrtněte **Zobrazit soubor manifestu „appsscript.json“ v editoru**.
3. Vytvořte/přepište soubory přesně těmito názvy a obsahem z této složky:
   | Soubor v editoru | Zdroj |
   |---|---|
   | `Code.gs` (přepište výchozí) | `gas/Code.gs` |
   | `Seed.gs` (+ → Skript) | `gas/Seed.gs` |
   | `Index` (+ → HTML; název **Index**) | `gas/Index.html` |
   | `appsscript.json` | `gas/appsscript.json` |
4. Uložte (💾).

## 2. Inicializace dat
1. Obnovte tabulku (F5) – objeví se menu **Správa budov**.
2. **Správa budov → Inicializovat data**, potvrďte oprávnění (účet → Pokročilé → Přejít → Povolit).
   Vzniknou listy `app_*` s daty a složka „Správa budov PS – fotografie“ na Disku. Vy se stanete správcem.
3. Další správce přidáte přes **Správa budov → Nastavit správce…**

## 3. Nasazení aplikace
1. **Nasadit → Nová implementace → Typ: Webová aplikace**
2. **Spustit jako: Já** · **Kdo má přístup: Kdokoli v organizaci Pražské služby**
3. Zkopírujte adresu (`https://script.google.com/a/macros/psas.cz/s/…/exec`) a pošlete ji kolegům.
   Na telefonu: otevřít → sdílet/menu → **Přidat na plochu**.

## Aktualizace aplikace
Po změně kódu: **Nasadit → Spravovat nasazení → ✏ → Verze: Nová verze → Nasadit** (adresa zůstane stejná).

## Bezpečnost – co je dobré vědět
- Přístup mají jen přihlášení uživatelé domény `@psas.cz` (Google kontroluje přihlášení, hesla se nikde neukládají). Kód to ověřuje ještě jednou na serveru.
- Aplikace běží pod vaším účtem, proto mají všichni uživatelé přístup jen přes ni – ke zdrojové tabulce a složce s fotkami přístup nepotřebují. **Tabulku ani složku nesdílejte širšímu okruhu**, než chcete.
- Smazat záznam může jen správce (závadu i její autor).
- Kontakty a Majetek vidí všichni přihlášení zaměstnanci. Pokud to nechcete, napište mi a omezíme to jen na správce.
