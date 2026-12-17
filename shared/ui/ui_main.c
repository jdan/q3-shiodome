/* The engine insists on a UI module. Ours is empty: menus and hints are HTML in web/index.html. */
#include "../../engine/code/qcommon/q_shared.h"
#include "../../engine/code/renderercommon/tr_types.h"
#include "../../engine/code/client/keycodes.h"
#include "../../engine/code/ui/ui_public.h"

void trap_Print( const char *text );
void trap_Error( const char *text );

intptr_t vmMain( int command, int arg0, int arg1, int arg2, int arg3, int arg4, int arg5, int arg6, int arg7, int arg8, int arg9, int arg10, int arg11 ) {
	return command == UI_GETAPIVERSION ? UI_API_VERSION : 0;
}

void QDECL Com_Printf( const char *fmt, ... ) { trap_Print( fmt ); }
void QDECL Com_Error( int level, const char *fmt, ... ) { trap_Error( fmt ); }
