export namespace models {
	
	export class AdapterInfo {
	    port: string;
	    name: string;
	    vid: string;
	    pid: string;
	    isKnownOBD: boolean;
	
	    static createFrom(source: any = {}) {
	        return new AdapterInfo(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.port = source["port"];
	        this.name = source["name"];
	        this.vid = source["vid"];
	        this.pid = source["pid"];
	        this.isKnownOBD = source["isKnownOBD"];
	    }
	}
	export class ConnectionStatus {
	    connected: boolean;
	    port: string;
	    baudRate: number;
	    protocol: string;
	    firmwareVer: string;
	    vin: string;
	    // Go type: time
	    connectedAt: any;
	
	    static createFrom(source: any = {}) {
	        return new ConnectionStatus(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.connected = source["connected"];
	        this.port = source["port"];
	        this.baudRate = source["baudRate"];
	        this.protocol = source["protocol"];
	        this.firmwareVer = source["firmwareVer"];
	        this.vin = source["vin"];
	        this.connectedAt = this.convertValues(source["connectedAt"], null);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class DTC {
	    code: string;
	    category: string;
	    description: string;
	    status: string;
	    // Go type: time
	    firstSeen: any;
	
	    static createFrom(source: any = {}) {
	        return new DTC(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.code = source["code"];
	        this.category = source["category"];
	        this.description = source["description"];
	        this.status = source["status"];
	        this.firstSeen = this.convertValues(source["firstSeen"], null);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}

}

