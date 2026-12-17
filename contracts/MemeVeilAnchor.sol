// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title MemeVeilAnchor — onchain commitment registry for private launch plans.
/// @notice A Four.meme creator anchors keccak256(plan || salt) before launch.
///         Allocation stays hidden; at reveal time anyone can check the revealed
///         plan against the anchored hash. The creator cannot rewrite history.
/// @dev Demo design only — not deployed, no funds. The live demo uses salted
///      SHA-256 offchain with the same reveal/verify flow.
contract MemeVeilAnchor {
    struct Anchor { bytes32 commitment; address creator; uint64 anchoredAt; bool revealed; }
    mapping(address => Anchor) public anchors; // token => anchor

    event Anchored(address indexed token, address indexed creator, bytes32 commitment);
    event Revealed(address indexed token, bytes32 commitment);

    function anchor(address token, bytes32 commitment) external {
        require(anchors[token].commitment == bytes32(0), "already anchored");
        anchors[token] = Anchor(commitment, msg.sender, uint64(block.timestamp), false);
        emit Anchored(token, msg.sender, commitment);
    }

    /// @notice Verify revealed plan bytes + salt against the anchored commitment.
    function verify(address token, bytes calldata plan, bytes32 salt) external view returns (bool) {
        return keccak256(abi.encodePacked(plan, salt)) == anchors[token].commitment;
    }

    function markRevealed(address token) external {
        require(msg.sender == anchors[token].creator, "creator only");
        anchors[token].revealed = true;
        emit Revealed(token, anchors[token].commitment);
    }
}
