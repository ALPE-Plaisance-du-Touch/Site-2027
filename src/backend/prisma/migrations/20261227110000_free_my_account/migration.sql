-- The WordPress migration redirected its former account page, which hid « Mon compte ». These
-- addresses are now refused as sources (src/content/redirects.ts).
DELETE FROM "redirect" WHERE "source" IN ('/connexion', '/mon-compte', '/ma-famille');
