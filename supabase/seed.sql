insert into public.cities (name, state_code)
values
  ('Sao Paulo', 'SP'),
  ('Campinas', 'SP'),
  ('Rio de Janeiro', 'RJ')
on conflict (name, state_code) do update
set active = excluded.active;

insert into public.service_categories (name, slug, description, sort_order)
values
  ('Casa e reparos', 'casa-reparos', 'Servicos de manutencao e melhorias residenciais.', 10),
  ('Aulas', 'aulas', 'Aulas e apoio para diferentes objetivos.', 20),
  ('Tecnologia', 'tecnologia', 'Suporte e projetos de tecnologia.', 30),
  ('Eventos', 'eventos', 'Servicos para organizacao de eventos.', 40),
  ('Design', 'design', 'Servicos de design e criacao.', 50)
on conflict (slug) do update
set active = true,
    sort_order = excluded.sort_order;
