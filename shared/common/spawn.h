/* Reading map entities, for both the server and client modules. */
#ifndef SPAWN_H
#define SPAWN_H

#define SPAWN_KEYS 24

typedef struct {
	int		n;
	char	key[SPAWN_KEYS][32];
	char	value[SPAWN_KEYS][512];
} spawn_t;

qboolean	Spawn_Read( spawn_t *e );		/* next entity, or qfalse at the end of the map */
const char	*Spawn_String( const spawn_t *e, const char *key, const char *fallback );
float		Spawn_Float( const spawn_t *e, const char *key, float fallback );
void		Spawn_Vec( const spawn_t *e, const char *key, vec3_t out );	/* 0 0 0 if missing */
int			Spawn_Floats( const char *text, float *out, int max );
qboolean	Spawn_Is( const spawn_t *e, const char *classname );

#endif
