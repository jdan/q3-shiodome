/* Walking. The server runs this for real and the client runs it to predict, so it must live in one place. */
#ifndef WALK_H
#define WALK_H

#include "spawn.h"

#define STAT_FADE	STAT_ARMOR		/* 0-100, how black the screen is (lifts) */

void	Walk_Init( void );
void	Walk_Entity( const spawn_t *e );	/* picks up trigger_conveyor */
void	Walk_Move( pmove_t *pm );			/* the caller fills in ps, cmd, trace and pointcontents */

#endif
