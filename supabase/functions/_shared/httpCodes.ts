/** The request succeeded. */
export const OK = 200;
/** The request created a resource. */
export const CREATED = 201;
/** Processing has been accepted and may complete asynchronously. */
export const ACCEPTED = 202;
/** A proxy transformed the origin's successful response. */
export const NON_AUTHORITATIVE_INFORMATION = 203;
/** The request succeeded without a response body. */
export const NO_CONTENT = 204;
/** The client should reset the view that submitted the request. */
export const RESET_CONTENT = 205;
/** The body contains the requested byte range. */
export const PARTIAL_CONTENT = 206;
/** The body reports outcomes for several resources. */
export const MULTI_STATUS = 207;
/** A resource was already listed in another WebDAV response. */
export const ALREADY_REPORTED = 208;
/** The server applied instance manipulation to the response. */
export const IM_USED = 226;
/** The resource has several available representations. */
export const MULTIPLE_CHOICES = 300;
/** The resource has permanently moved to another URI. */
export const MOVED_PERMANENTLY = 301;
/** The resource is temporarily available at another URI. */
export const FOUND = 302;
/** Retrieve the response to this request from another URI with GET. */
export const SEE_OTHER = 303;
/** The client can reuse its cached representation. */
export const NOT_MODIFIED = 304;
/** Redirect temporarily and preserve the request method. */
export const TEMPORARY_REDIRECT = 307;
/** Redirect permanently and preserve the request method. */
export const PERMANENT_REDIRECT = 308;
/** The request was malformed or otherwise invalid. */
export const BAD_REQUEST = 400;
/** The request lacks valid authentication credentials. */
export const UNAUTHORIZED = 401;
/** Status reserved for payment requirements. */
export const PAYMENT_REQUIRED = 402;
/** The server declines to authorize the request. */
export const FORBIDDEN = 403;
/** The requested resource could not be found. */
export const NOT_FOUND = 404;
/** The resource does not support this request method. */
export const METHOD_NOT_ALLOWED = 405;
/** The server cannot produce an acceptable representation. */
export const NOT_ACCEPTABLE = 406;
/** Authenticate with the proxy before retrying. */
export const PROXY_AUTHENTICATION_REQUIRED = 407;
/** The server timed out waiting for the complete request. */
export const REQUEST_TIMEOUT = 408;
/** The request conflicts with the current resource state. */
export const CONFLICT = 409;
/** The resource is permanently unavailable. */
export const GONE = 410;
/** The request needs a Content-Length header. */
export const LENGTH_REQUIRED = 411;
/** A request precondition evaluated to false. */
export const PRECONDITION_FAILED = 412;
/** The request body exceeds the server's limit. */
export const PAYLOAD_TOO_LARGE = 413;
/** The request URI exceeds the server's limit. */
export const URI_TOO_LONG = 414;
/** The server does not accept the request media type. */
export const UNSUPPORTED_MEDIA_TYPE = 415;
/** The resource cannot satisfy the requested range. */
export const REQUESTED_RANGE_NOT_SATISFIABLE = 416;
/** The server cannot meet the request's Expect header. */
export const EXPECTATION_FAILED = 417;
/** The server understood the contents but cannot process them. */
export const UNPROCESSABLE_ENTITY = 422;
/** The affected resource is locked. */
export const LOCKED = 423;
/** Another action this request depended on failed. */
export const FAILED_DEPENDENCY = 424;
/** Retry without early data because the request may be replayed. */
export const TOO_EARLY = 425;
/** Upgrade the protocol before retrying. */
export const UPGRADE_REQUIRED = 426;
/** Retry with a conditional request, such as If-Match. */
export const PRECONDITION_REQUIRED = 428;
/** The client exceeded the server's request rate limit. */
export const TOO_MANY_REQUESTS = 429;
/** One or more request headers exceed the accepted size. */
export const REQUEST_HEADER_FIELDS_TOO_LARGE = 431;
/** The resource is unavailable for legal reasons. */
export const UNAVAILABLE_FOR_LEGAL_REASONS = 451;
/** An unexpected server error prevented completion. */
export const INTERNAL_SERVER_ERROR = 500;
/** The server does not support functionality the request needs. */
export const NOT_IMPLEMENTED = 501;
/** The gateway received an invalid upstream response. */
export const BAD_GATEWAY = 502;
/** The service is temporarily unable to accept the request. */
export const SERVICE_UNAVAILABLE = 503;
/** The gateway timed out waiting for an upstream response. */
export const GATEWAY_TIMEOUT = 504;
/** The server does not support this HTTP version. */
export const HTTP_VERSION_NOT_SUPPORTED = 505;
/** The selected variant also negotiates, preventing resolution. */
export const VARIANT_ALSO_NEGOTIATES = 506;
/** The server lacks storage needed to complete the request. */
export const INSUFFICIENT_STORAGE = 507;
/** A loop prevented the server from completing the operation. */
export const LOOP_DETECTED = 508;
/** Nonstandard status for an exceeded bandwidth limit. */
export const BANDWIDTH_LIMIT_EXCEEDED = 509;
/** The request needs further policy extensions. */
export const NOT_EXTENDED = 510;
/** Authenticate to the network before making requests. */
export const NETWORK_AUTHENTICATION_REQUIRED = 511;
