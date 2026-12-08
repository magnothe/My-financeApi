const { Model, DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  class PasswordReset extends Model {
    static associate(db) {
      PasswordReset.belongsTo(db.User, { foreignKey: 'user_id', as: 'user' });
    }
  }

  PasswordReset.init({
    user_id: { type: DataTypes.INTEGER, allowNull: false },
    token_hash: { type: DataTypes.STRING(64), allowNull: false },
    expires_at: { type: DataTypes.DATE, allowNull: false },
    used_at: DataTypes.DATE,
  }, { sequelize, tableName: 'password_resets', underscored: true, updatedAt: false });

  return PasswordReset;
};
