#include "../../engine/code/qcommon/q_shared.h"
#include "spawn.h"

qboolean trap_GetEntityToken( char *buffer, int size );

qboolean Spawn_Read( spawn_t *e ) {
	char key[MAX_TOKEN_CHARS], value[MAX_TOKEN_CHARS];

	e->n = 0;
	if ( !trap_GetEntityToken( key, sizeof( key ) ) || key[0] != '{' ) return qfalse;
	while ( trap_GetEntityToken( key, sizeof( key ) ) && key[0] != '}' ) {
		trap_GetEntityToken( value, sizeof( value ) );
		if ( e->n == SPAWN_KEYS ) continue;
		Q_strncpyz( e->key[e->n], key, sizeof( e->key[0] ) );
		Q_strncpyz( e->value[e->n], value, sizeof( e->value[0] ) );
		e->n++;
	}
	return qtrue;
}

const char *Spawn_String( const spawn_t *e, const char *key, const char *fallback ) {
	int i;
	for ( i = 0 ; i < e->n ; i++ ) if ( !strcmp( e->key[i], key ) ) return e->value[i];
	return fallback;
}

float Spawn_Float( const spawn_t *e, const char *key, float fallback ) {
	const char *s = Spawn_String( e, key, "" );
	return s[0] ? atof( s ) : fallback;
}

int Spawn_Floats( const char *text, float *out, int max ) {
	char *p = (char *)text, *tok;
	int n = 0;
	while ( n < max ) {
		tok = COM_Parse( &p );
		if ( !tok[0] ) break;
		out[n++] = atof( tok );
	}
	return n;
}

void Spawn_Vec( const spawn_t *e, const char *key, vec3_t out ) {
	VectorClear( out );
	Spawn_Floats( Spawn_String( e, key, "" ), out, 3 );
}

qboolean Spawn_Is( const spawn_t *e, const char *classname ) {
	return !strcmp( Spawn_String( e, "classname", "" ), classname );
}
