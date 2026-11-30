-- Relecture des appréciations : statut, souvenirs en vrac et commentaire privé (jamais publiés).
-- `status` null = jamais relue avec ce suivi : l'appli en déduit « validée » si le texte a déjà été
-- reporté ou publié, sinon « à relire ». Aucune donnée existante n'est modifiée.

alter table public.appreciation
  add column status text check (status in ('to_review', 'validated', 'rejected')),
  add column validated_at timestamptz,
  add column modified_after_validation_at timestamptz,
  add column raw_memories text check (char_length(raw_memories) <= 4000),
  add column private_comment text check (char_length(private_comment) <= 2000);
