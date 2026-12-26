import OrcaComputerUseMacOSCore
import XCTest

final class TrustedOrcaApplicationTests: XCTestCase {
    func testTrustsOnlyTheForkRuntimeIdentity() {
        XCTAssertTrue(TrustedOrcaApplication.isTrusted(bundleId: "com.gsxdsm.orca.dev.runtime"))
        XCTAssertFalse(TrustedOrcaApplication.isTrusted(bundleId: "com.gsxdsm.orca.dev"))
        XCTAssertFalse(TrustedOrcaApplication.isTrusted(bundleId: "com.gsxdsm.orca.dev.runtime.other"))
    }
}
