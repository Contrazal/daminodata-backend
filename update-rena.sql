-- Mise à jour massive des entreprises RENA
DO $$
DECLARE
    r RECORD;
    reason_text TEXT;
    neq_val TEXT;
    infraction_val TEXT;
    decision_val TEXT;
    info_val TEXT;
    category_val TEXT;
    end_date_val TEXT;
BEGIN
    -- Créer une table temporaire avec les données RENA
    CREATE TEMP TABLE temp_rena (
        neq TEXT,
        infraction TEXT,
        decision TEXT,
        info TEXT,
        category TEXT,
        end_date TEXT
    );
    
    -- Ici, on pourrait importer les données, mais pour l'instant on va faire manuellement
    RAISE NOTICE 'Exécutez d'abord l import via Python ou Node.js';
END $$;