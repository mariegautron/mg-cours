-- Observations « Privé » : visibles par Marie, jamais reprises ailleurs (appréciations, documents).
-- Observation d'oral : une par personne et par évaluation, saisie pendant le passage.
-- Aucune donnée existante n'est modifiée.

alter table public.student_observation
  add column is_private boolean not null default false,
  add column assessment_id uuid references public.assessment (id) on delete set null,
  add constraint student_observation_assessment_student_key unique (assessment_id, student_id);

alter table public.group_observation
  add column is_private boolean not null default false;
