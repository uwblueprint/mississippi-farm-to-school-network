import type { MigrationFn } from 'umzug/lib/types';
import type { Sequelize } from 'sequelize-typescript';
import { DataTypes } from 'sequelize';

export const up: MigrationFn = async (params) => {
  const sequelize = params.context as Sequelize;
  const queryInterface = sequelize.getQueryInterface();

  await queryInterface.addColumn('farms', 'about_us', {
    type: DataTypes.TEXT,
    allowNull: true,
  });
  await queryInterface.addColumn('farms', 'primary_contact_name', {
    type: DataTypes.STRING,
    allowNull: true,
  });
  await queryInterface.addColumn('farms', 'growing_practices_other', {
    type: DataTypes.TEXT,
    allowNull: true,
  });
  await queryInterface.addColumn('farms', 'food_safety_other', {
    type: DataTypes.TEXT,
    allowNull: true,
  });
  await queryInterface.addColumn('farms', 'farmers_markets', {
    type: DataTypes.TEXT,
    allowNull: true,
  });

  await queryInterface.sequelize.query(
    'ALTER TABLE "farms" ALTER COLUMN "minimum_order" TYPE TEXT USING "minimum_order"::text;'
  );
};

export const down: MigrationFn = async (params) => {
  const sequelize = params.context as Sequelize;
  const queryInterface = sequelize.getQueryInterface();

  await queryInterface.sequelize.query(`
    ALTER TABLE "farms" ALTER COLUMN "minimum_order" TYPE INTEGER USING (
      CASE WHEN "minimum_order" ~ '^[0-9]+$' THEN "minimum_order"::integer ELSE NULL END
    );
  `);

  await queryInterface.removeColumn('farms', 'farmers_markets');
  await queryInterface.removeColumn('farms', 'food_safety_other');
  await queryInterface.removeColumn('farms', 'growing_practices_other');
  await queryInterface.removeColumn('farms', 'primary_contact_name');
  await queryInterface.removeColumn('farms', 'about_us');
};
