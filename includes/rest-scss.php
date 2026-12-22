<?php
/**
 * REST routes for the SCSS dock.
 *
 * @package TokenForge_Crucible
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Compiles the source and reports whether it is valid.
 *
 * @param string $source SCSS source.
 * @return array
 */
function tokenforge_crucible_scss_status( $source ) {
	$result = tokenforge_crucible_compile( $source );

	return array(
		'ok'    => null === $result['error'],
		'error' => $result['error'],
	);
}

/**
 * An error of a compile, as seen from the document open in the dock: the message names the file
 * the error is in only when that is not the open one.
 *
 * @param mixed  $error Error of tokenforge_crucible_compile(), or null.
 * @param string $from  The text that was compiled ('' = the Global SCSS).
 * @param string $view  The document open in the dock ('' = the Global SCSS).
 * @return mixed
 */
function tokenforge_crucible_scss_error_for( $error, $from, $view ) {
	if ( null === $error ) {
		return null;
	}
	$error         = is_array( $error ) ? $error : array(
		'message' => (string) $error,
		'line'    => 0,
		'column'  => 0,
	);
	$file          = isset( $error['file'] ) ? (string) $error['file'] : $from;
	$error['file'] = $file;
	// tokenforge_crucible_compile() has named the file when it is not the one it compiled;
	// the message should name it when it is not the open one.
	$named = $file !== $from;
	$other = $file !== $view;
	if ( ( $named && $other ) || ( ! $named && ! $other ) ) {
		return $error;
	}
	$line = isset( $error['line'] ) ? (int) $error['line'] : 0;
	$name = '' === $file ? __( 'Global SCSS', 'tokenforge-crucible' ) : $file;
	/* translators: 1: error message, 2: file name, 3: line number. */
	$wrap                   = sprintf( __( '%1$s (in the file "%2$s", line %3$d)', 'tokenforge-crucible' ), "\0", $name, $line );
	list( $before, $after ) = array_pad( explode( "\0", $wrap, 2 ), 2, '' );
	$message                = isset( $error['message'] ) ? (string) $error['message'] : '';
	if ( ! $named ) {
		// Without a line (a text that is too large) only the file is named.
		/* translators: 1: error message, 2: file name. */
		$error['message'] = $line ? $before . $message . $after : sprintf( __( '%1$s (in the file "%2$s")', 'tokenforge-crucible' ), $message, $name );
		return $error;
	}
	// Take the name off again. Built back and compared, as either end can be empty.
	$inner = (string) substr( $message, strlen( $before ), strlen( $message ) - strlen( $before ) - strlen( $after ) );
	if ( $before . $inner . $after === $message ) {
		$error['message'] = $inner;
	}
	return $error;
}

/**
 * Compiles the Global SCSS with the dock's unsaved files, for its live preview. Stores nothing.
 *
 * The CSS is the Global SCSS with those files. A page file that is open is compiled by itself,
 * and a partial that is open is also checked in the page files that load it. With page_ids, the
 * answer has the page files' CSS for those posts, with the unsaved text.
 *
 * @param string $source The Global SCSS, as in the dock.
 * @param array  $body   Request: files (name => { code, pages, types }), file (the open one), page_ids.
 * @return array { ok, css (null when the Global SCSS does not compile), error, page: { css, loads } }
 */
function tokenforge_crucible_scss_preview( $source, $body ) {
	$fail   = static function ( $message ) {
		return array(
			'ok'    => false,
			'css'   => null,
			'error' => array(
				'message' => $message,
				'line'    => 0,
				'column'  => 0,
				'file'    => '',
			),
		);
	};
	$open   = isset( $body['file'] ) ? $body['file'] : '';
	$drafts = isset( $body['files'] ) ? $body['files'] : array();
	if ( '' !== $open && '' === tokenforge_crucible_scss_file_name( $open ) ) {
		return $fail( __( 'Not a file name. Use lower case letters, digits, "-" and "_", with "/" for folders (up to four parts).', 'tokenforge-crucible' ) );
	}
	if ( ! is_array( $drafts ) || count( $drafts ) > TOKENFORGE_CRUCIBLE_SCSS_FILES_MAX ) {
		return $fail( __( 'No SCSS was sent.', 'tokenforge-crucible' ) );
	}
	foreach ( $drafts as $name => $draft ) {
		if ( '' === tokenforge_crucible_scss_file_name( (string) $name ) ) {
			return $fail( __( 'Not a file name. Use lower case letters, digits, "-" and "_", with "/" for folders (up to four parts).', 'tokenforge-crucible' ) );
		}
		if ( ! is_array( $draft ) || ! isset( $draft['code'] ) || ! is_string( $draft['code'] ) ) {
			return $fail( __( 'No SCSS was sent.', 'tokenforge-crucible' ) );
		}
		if ( strlen( str_replace( "\r\n", "\n", $draft['code'] ) ) > TOKENFORGE_CRUCIBLE_SCSS_MAX_BYTES ) {
			/* translators: %s: file name. */
			return $fail( sprintf( __( 'The file "%s" is larger than 100 KB.', 'tokenforge-crucible' ), $name ) );
		}
	}

	// The unsaved files over the saved ones (replaced, not merged: a file name can be a number).
	$files = array_replace( tokenforge_crucible_scss_files(), tokenforge_crucible_scss_files_clean( $drafts ) );
	$main  = tokenforge_crucible_compile( $source, '', $files );
	$error = tokenforge_crucible_scss_error_for( $main['error'], '', $open );

	if ( isset( $files[ $open ] ) && ( $files[ $open ]['pages'] || $files[ $open ]['types'] ) ) {
		// A page file compiles by itself: its own error comes first.
		$r     = tokenforge_crucible_compile( $files[ $open ]['code'], $open, $files );
		$error = null === $r['error'] ? $error : tokenforge_crucible_scss_error_for( $r['error'], $open, $open );
	} elseif ( isset( $files[ $open ] ) && null === $error ) {
		// A partial may be loaded only by page files (a save checks those too).
		// shortcut: the first 10 page files that load it, so typing stays quick; a save checks them all.
		$checked = 0;
		foreach ( $files as $name => $file ) {
			if ( ! $file['pages'] && ! $file['types'] ) {
				continue;
			}
			$bundle = tokenforge_crucible_bundle( $file['code'], (string) $name, $files );
			if ( null === $bundle['error'] && ! in_array( $open, array_column( (array) $bundle['map'], 0 ), true ) ) {
				continue;
			}
			$r = tokenforge_crucible_compile( $file['code'], (string) $name, $files );
			if ( null !== $r['error'] ) {
				$error = tokenforge_crucible_scss_error_for( $r['error'], (string) $name, $open );
				break;
			}
			if ( ++$checked >= 10 ) {
				break;
			}
		}
	}

	$out = array(
		'ok'    => null === $error,
		'css'   => null === $main['error'] ? $main['css'] : null,
		'error' => $error,
	);

	$ids = isset( $body['page_ids'] ) && is_array( $body['page_ids'] ) ? $body['page_ids'] : array();
	$ids = array_slice( array_values( array_filter( array_map( 'absint', array_filter( $ids, 'is_scalar' ) ) ) ), 0, 10 );
	if ( $ids ) {
		// The first ID is the page shown (the others: the templates around it).
		$type  = (string) get_post_type( $ids[0] );
		$loads = static function ( $file ) use ( $ids, $type ) {
			return array_intersect( $file['pages'], $ids ) || ( '' !== $type && in_array( $type, $file['types'], true ) );
		};
		$new   = array();
		foreach ( $drafts ? $files : array() as $name => $file ) {
			if ( $loads( $file ) ) {
				$r = tokenforge_crucible_compile( $file['code'], (string) $name, $files );
				// With an error the saved CSS of that file stays.
				if ( null === $r['error'] ) {
					$new[ $name ] = (string) $r['css'];
				}
			}
		}
		$out['page'] = array(
			'css'   => tokenforge_crucible_page_css( $ids, $type, tokenforge_crucible_page_map_of( $files ), $new ),
			'loads' => isset( $files[ $open ] ) && $loads( $files[ $open ] ),
		);
	}

	return $out;
}

/**
 * Reference data for the dock (empty for now).
 *
 * @return array
 */
function tokenforge_crucible_scss_reference() {
	return array();
}

/**
 * Stores the Global SCSS: a history snapshot first (so the save can be undone), then the
 * source, the builder class sync and the stylesheet.
 *
 * @param string $source SCSS source.
 * @return array The result of the builder class sync.
 */
function tokenforge_crucible_scss_store( $source ) {
	// A save of the same text changes nothing, so it needs no snapshot.
	if ( (string) get_option( tokenforge_crucible_scss_option(), '' ) !== $source ) {
		tokenforge_crucible_snapshot();
	}
	update_option( tokenforge_crucible_scss_option(), $source, false );
	$sync = TokenForgeCrucible\Scss_Sync::push();
	\TokenForge\Css_Generator::get_instance()->generate();

	return $sync;
}

/**
 * Registers the dock routes.
 */
function tokenforge_crucible_register_dock_routes() {
	$permission = 'tokenforge_crucible_can_edit_scss';

	register_rest_route(
		'tokenforge-crucible/v1',
		'/scss',
		array(
			'methods'             => 'GET',
			'permission_callback' => $permission,
			'callback'            => static function () {
				$source = (string) get_option( tokenforge_crucible_scss_option(), '' );
				$sync   = tokenforge_crucible_sync_settings();

				return rest_ensure_response(
					array(
						'source'      => $source,
						'rev'         => md5( $source ),
						'enabled'     => tokenforge_crucible_scss_enabled(),
						'sync'        => ! empty( $sync['sync'] ),
						'sync_pull'   => ! empty( $sync['sync_pull'] ),
						'sync_create' => ! empty( $sync['sync_create'] ),
						'status'      => tokenforge_crucible_scss_status( $source ),
						'ref'         => tokenforge_crucible_scss_reference(),
						'recipes'     => \TokenForge\Recipes::all(),
						'recipes_on'  => ! empty( \TokenForge\Recipes::settings()['enabled'] ),
					)
				);
			},
		)
	);

	register_rest_route(
		'tokenforge-crucible/v1',
		'/scss-sync-settings',
		array(
			'methods'             => 'POST',
			'permission_callback' => $permission,
			'callback'            => static function ( $request ) {
				tokenforge_crucible_snapshot();
				tokenforge_crucible_sync_save( (array) $request->get_json_params() );
				$sync = tokenforge_crucible_sync_settings();

				return rest_ensure_response(
					array(
						'ok'          => true,
						'sync'        => $sync['sync'],
						'sync_pull'   => $sync['sync_pull'],
						'sync_create' => $sync['sync_create'],
					)
				);
			},
		)
	);

	register_rest_route(
		'tokenforge-crucible/v1',
		'/scss-rev',
		array(
			'methods'             => 'GET',
			'permission_callback' => $permission,
			'callback'            => static function () {
				return rest_ensure_response(
					array( 'rev' => md5( (string) get_option( tokenforge_crucible_scss_option(), '' ) ) )
				);
			},
		)
	);

	register_rest_route(
		'tokenforge-crucible/v1',
		'/scss-compile',
		array(
			'methods'             => 'POST',
			'permission_callback' => $permission,
			'callback'            => static function ( $request ) {
				$body   = (array) $request->get_json_params();
				$source = isset( $body['source'] ) ? (string) $body['source'] : '';
				// The dock with SCSS files open or unsaved, or page files to show.
				if ( isset( $body['file'] ) || isset( $body['files'] ) || isset( $body['page_ids'] ) ) {
					return rest_ensure_response( tokenforge_crucible_scss_preview( $source, $body ) );
				}
				$result = tokenforge_crucible_compile( $source );

				return rest_ensure_response(
					array(
						'ok'    => null === $result['error'],
						'css'   => $result['css'],
						'error' => $result['error'],
					)
				);
			},
		)
	);

	register_rest_route(
		'tokenforge-crucible/v1',
		'/css-version',
		array(
			'methods'             => 'GET',
			'permission_callback' => $permission,
			'callback'            => static function () {
				$generator = \TokenForge\Css_Generator::get_instance();

				return rest_ensure_response(
					array(
						'ver' => $generator->version(),
						'url' => $generator->css_url(),
					)
				);
			},
		)
	);

	register_rest_route(
		'tokenforge-crucible/v1',
		'/cheatsheet',
		array(
			'methods'             => 'GET',
			'permission_callback' => $permission,
			'callback'            => static function () {
				return rest_ensure_response( array( 'groups' => \TokenForge\Cheatsheet::data() ) );
			},
		)
	);

	register_rest_route(
		'tokenforge-crucible/v1',
		'/scss-save',
		array(
			'methods'             => 'POST',
			'permission_callback' => $permission,
			'callback'            => static function ( $request ) {
				$body = (array) $request->get_json_params();

				$generator = \TokenForge\Css_Generator::get_instance();
				$flagged   = isset( $body['enabled'] );

				if ( $flagged ) {
					tokenforge_crucible_snapshot();
					update_option( 'tokenforge_crucible_scss_enabled', ! empty( $body['enabled'] ), false );
				}

				if ( ! isset( $body['source'] ) || ! is_string( $body['source'] ) ) {
					if ( $flagged ) {
						$generator->generate();
					}
					return rest_ensure_response(
						array(
							'ok'    => false,
							'error' => 'No source.',
						)
					);
				}

				$source  = str_replace( "\r\n", "\n", $body['source'] );
				$current = (string) get_option( tokenforge_crucible_scss_option(), '' );

				// Larger sources cannot compile or be imported back (see tokenforge_crucible_compile()).
				if ( strlen( $source ) > TOKENFORGE_CRUCIBLE_SCSS_MAX_BYTES ) {
					if ( $flagged ) {
						$generator->generate();
					}
					return rest_ensure_response(
						array(
							'ok'    => false,
							'error' => 'SCSS is larger than 100 KB.',
						)
					);
				}

				if ( empty( $body['force'] ) && isset( $body['rev'] ) && md5( $current ) !== $body['rev'] && $source !== $current ) {
					if ( $flagged ) {
						$generator->generate();
					}
					return rest_ensure_response(
						array(
							'ok'       => false,
							'conflict' => true,
							'source'   => $current,
							'rev'      => md5( $current ),
						)
					);
				}

				$sync = tokenforge_crucible_scss_store( $source );
				// The push may have rewritten the source.
				$source = (string) get_option( tokenforge_crucible_scss_option(), '' );

				return rest_ensure_response(
					array(
						'ok'          => true,
						'rev'         => md5( $source ),
						'source'      => $source,
						'status'      => tokenforge_crucible_scss_status( $source ),
						'css_ver'     => $generator->version(),
						'css_url'     => $generator->css_url(),
						'synced'      => $sync['classes'],
						'sync_errors' => $sync['errors'],
					)
				);
			},
		)
	);

	register_rest_route(
		'tokenforge-crucible/v1',
		'/scss-live',
		array(
			'methods'             => 'POST',
			'permission_callback' => $permission,
			'callback'            => static function ( $request ) {
				$body = (array) $request->get_json_params();

				if ( ! TokenForgeCrucible\Scss_Sync::enabled() || ! isset( $body['source'] ) || ! is_string( $body['source'] ) ) {
					return rest_ensure_response( array( 'ok' => false ) );
				}

				$source = $body['source'];
				$list   = array();
				$items  = isset( $body['classes'] ) && is_array( $body['classes'] ) ? array_slice( $body['classes'], 0, 300 ) : array();

				foreach ( $items as $item ) {
					if ( ! is_array( $item ) || ! isset( $item['name'] ) || ! is_string( $item['name'] ) ) {
						continue;
					}
					$list[] = array(
						'name'     => $item['name'],
						'settings' => isset( $item['settings'] ) && is_array( $item['settings'] ) ? $item['settings'] : array(),
						'old'      => isset( $item['old'] ) && is_array( $item['old'] ) ? $item['old'] : array(),
					);
				}

				if ( isset( $body['mode'] ) && 'pull' === $body['mode'] ) {
					$out = TokenForgeCrucible\Scss_Sync::live_pull( $source, $list );

					return rest_ensure_response(
						array(
							'ok'     => true,
							'source' => $out !== $source ? $out : null,
						)
					);
				}

				$r = TokenForgeCrucible\Scss_Sync::push(
					array(
						'source'  => $source,
						'classes' => $list,
						'dry'     => true,
					)
				);

				return rest_ensure_response(
					array(
						'ok'      => true,
						'classes' => $r['classes'],
						'errors'  => $r['errors'],
					)
				);
			},
		)
	);
}
add_action( 'rest_api_init', 'tokenforge_crucible_register_dock_routes' );
