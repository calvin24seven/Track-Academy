-- Foundation staff row is required for URN access, but URN role is separate.
insert into public.ta_staff_accounts(email,role,active) values
  ('matthew@trackacademy.co.uk','editor',true),
  ('yvonne@trackacademy.co.uk','editor',true),
  ('athleticsclub@trackacademy.co.uk','editor',false)
on conflict (email) do nothing;
insert into urn.staff(email,urn_role,active,receives_alerts) values
  ('matthew@trackacademy.co.uk','admin',true,true),
  ('yvonne@trackacademy.co.uk','admin',true,true),
  ('athleticsclub@trackacademy.co.uk','processor',false,false)
on conflict (email) do nothing;
