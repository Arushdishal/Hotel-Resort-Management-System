// Netlify Database (Postgres) storage for the hotel backend.
//
// It exposes the same interface as the JSON file store in server.js
// (`read(collection)` and `mutate(action)`), so the business logic is unchanged.
// Each collection (users, sessions, rooms, bookings, invoices, messages) is kept
// as one JSON array in the `app_collections` table, preserving the record shapes
// the application already uses.

const { getDatabase } = require("@netlify/database");

// All writes take the same transaction-level lock, so read-modify-write
// operations stay serialized across every server instance, just like the
// single-process write queue used by the file store.
const WRITE_LOCK_KEY = 482_901_117;

function toRecords(collection, value) {
    if (value === undefined || value === null) {
        return [];
    }
    if (!Array.isArray(value)) {
        throw new Error(`Stored data in the ${collection} collection must be an array.`);
    }
    return value;
}

async function readWith(client, collection) {
    const result = await client.query(
        "SELECT records FROM app_collections WHERE name = $1",
        [collection]
    );
    return toRecords(collection, result.rows[0] && result.rows[0].records);
}

async function writeWith(client, collection, records) {
    if (!Array.isArray(records)) {
        throw new Error(`Records for the ${collection} collection must be an array.`);
    }
    await client.query(
        `INSERT INTO app_collections (name, records, updated_at)
         VALUES ($1, $2::jsonb, NOW())
         ON CONFLICT (name) DO UPDATE SET records = EXCLUDED.records, updated_at = NOW()`,
        [collection, JSON.stringify(records)]
    );
}

function createDatabaseStore() {
    let pool;
    function getPool() {
        if (!pool) {
            pool = getDatabase().pool;
        }
        return pool;
    }

    return {
        async read(collection) {
            return readWith(getPool(), collection);
        },
        async mutate(action) {
            const client = await getPool().connect();
            try {
                await client.query("BEGIN");
                await client.query("SELECT pg_advisory_xact_lock($1)", [WRITE_LOCK_KEY]);
                const result = await action({
                    read: (collection) => readWith(client, collection),
                    write: (collection, records) => writeWith(client, collection, records)
                });
                await client.query("COMMIT");
                return result;
            } catch (error) {
                await client.query("ROLLBACK").catch(() => {});
                throw error;
            } finally {
                client.release();
            }
        }
    };
}

function databaseConfigured() {
    return Boolean(process.env.NETLIFY_DB_URL);
}

module.exports = { createDatabaseStore, databaseConfigured };
