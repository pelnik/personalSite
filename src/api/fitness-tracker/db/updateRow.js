// Updates the row with this id from the fields that are defined, and returns
// the row. The routes pass every field they read from req.body, so a field the
// request left out arrives as undefined: skipping it keeps the column's current
// value instead of writing NULL. With no defined fields, nothing changes and
// the current row is returned.
//
// `table` and the field names come from the calling DB function, never from
// the request, so they're safe to put in the SQL.
async function updateRow(db, table, id, fields) {
  const entries = Object.entries(fields).filter(([, value]) => value !== undefined);

  if (entries.length === 0) {
    const {
      rows: [row],
    } = await db.query(`SELECT * FROM ${table} WHERE id = $1;`, [id]);
    return row;
  }

  const setString = entries.map(([key], index) => `"${key}" = $${index + 1}`).join(', ');
  const {
    rows: [row],
  } = await db.query(
    `
    UPDATE ${table}
    SET ${setString}
    WHERE id = $${entries.length + 1}
    RETURNING *;
    `,
    [...entries.map(([, value]) => value), id]
  );
  return row;
}

module.exports = { updateRow };
