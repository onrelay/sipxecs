import { AbstractLogger } from "../base/abstractLogger";
import { LogLevels } from "../defs/logLevel";


export class ConsoleLogger extends AbstractLogger {

    private static formatArgument( value: unknown, seen: WeakMap<object, object> ): unknown {
        if( value == null || typeof value !== "object" ) {
            return value;
        }

        const existing = seen.get( value );
        if( existing != null ) {
            return existing;
        }

        if( value instanceof Map ) {
            const result = new Map<unknown, unknown>();
            seen.set( value, result );
            for( const [key, entry] of value ) {
                result.set( ConsoleLogger.formatArgument( key, seen ), ConsoleLogger.formatArgument( entry, seen ) );
            }
            return result;
        }

        if( value instanceof Set ) {
            const result = new Set<unknown>();
            seen.set( value, result );
            for( const entry of value ) {
                result.add( ConsoleLogger.formatArgument( entry, seen ) );
            }
            return result;
        }

        if( !Array.isArray( value ) && !(value instanceof Error) && !(value instanceof Date) &&
            typeof value.toString === "function" && value.toString !== Object.prototype.toString ) {
            return value.toString();
        }

        const prototype = Object.getPrototypeOf( value );
        if( !Array.isArray( value ) && prototype !== Object.prototype && prototype !== null ) {
            return value;
        }

        const result: object = Array.isArray( value ) ? [] : Object.create( prototype );
        seen.set( value, result );
        for( const key of Reflect.ownKeys( value ) ) {
            const descriptor = Object.getOwnPropertyDescriptor( value, key )!;
            if( "value" in descriptor ) {
                descriptor.value = ConsoleLogger.formatArgument( descriptor.value, seen );
            }
            Object.defineProperty( result, key, descriptor );
        }
        return result;
    }

    private static output( output: (...parameters: unknown[]) => void, ...prefix: string[] ): (...parameters: unknown[]) => void {
        return ( ...parameters: unknown[] ) => {
            const seen = new WeakMap<object, object>();
            output( ...prefix, ...parameters.map( value => ConsoleLogger.formatArgument( value, seen ) ) );
        };
    }

    error = this.errorEnabled() ?
        ConsoleLogger.output( console.error.bind( console ), "(" + LogLevels.Error + ")", "(" + this.name + ")" ) : AbstractLogger.ignore.bind(AbstractLogger.ignore,"");

    warn = this.warnEnabled() ?
        ConsoleLogger.output( console.warn.bind( console ), "(" + LogLevels.Warn + ")", "(" + this.name + ")" ) : AbstractLogger.ignore.bind(AbstractLogger.ignore,"");

    info = this.infoEnabled() ?
        ConsoleLogger.output( console.info.bind( console ), "(" + LogLevels.Info + ")", "(" + this.name + ")" ) : AbstractLogger.ignore.bind(AbstractLogger.ignore,"");

    debug = this.debugEnabled() ? 
        ConsoleLogger.output( console.debug.bind( console ), "(" + LogLevels.Debug + ")", "(" + this.name + ")" ) : AbstractLogger.ignore.bind(AbstractLogger.ignore,"");
 
    traceIn = this.traceEnabled() ? 
        ConsoleLogger.output( console.debug.bind( console ), "(" + LogLevels.Trace + ")", "(" + this.name + ")", "--> enter" ) : AbstractLogger.ignore.bind(AbstractLogger.ignore,"");
    
    traceOut = this.traceEnabled() ? 
        ConsoleLogger.output( console.debug.bind( console ), "(" + LogLevels.Trace + ")", "(" + this.name + ")", "exit <--" ) : AbstractLogger.ignore.bind(AbstractLogger.ignore,"");

    traceInOut = this.traceEnabled() ? 
        ConsoleLogger.output( console.debug.bind( console ), "(" + LogLevels.Trace + ")", "(" + this.name + ")", "enter <--> exit" ) : AbstractLogger.ignore.bind(AbstractLogger.ignore,"");
}